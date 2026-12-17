import { useEffect, useState } from "react";
import { Alert, Button, Input, SimpleGrid, Stack, Text, useToast } from "@chakra-ui/react";
import useAuth from "../../../hooks/useAuth";
import { ROLES } from "../../../config/roles";
import api from "../../../api/api";
import { ENDPOINTS as E } from "../../../api/endpoints";
import { AccentButton, AppModal, SelectInput, TextInput } from "../../../components/common";
import { localDay } from "../../../utils/reporting";
import { errorText } from "../../shared/records/errorText";
import { list } from "../masters/masterApi";

const defaults = ["Shop rent", "Staff salaries", "Electricity and water", "Transportation",
  "Internet and telephone", "Maintenance", "Packaging", "Miscellaneous"];
const methods = { cash: "Cash", upi: "UPI", card: "Card", bank_transfer: "Bank transfer" };

export function ExpenseForm({ branchId, close, onSaved, report, row }) {
  const mode = report.mode || "expense";
  const { role } = useAuth();
  const requesting = role === ROLES.ADMIN && mode === "expense";
  const action = requesting ? "Submit expense request" : report.action;
  const category = mode === "category";
  const recurring = mode === "recurring";
  const pay = mode === "pay";
  const entry = recurring || mode === "expense";
  const [today] = useState(() => localDay(Date.now()));
  const [values, setValues] = useState({ branch: branchId || "", expense_date: today, start_date: today,
    frequency: "monthly", payment_method: pay ? "cash" : "" });
  const [options, setOptions] = useState(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  useEffect(() => {
    if (!entry) return;
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([requesting ? [] : list("branches", true, signal), api.get(E.EXPENSE_CATEGORIES, { signal })])
      .then(([all, response]) => {
        if (signal.aborted) return;
        const branches = all.filter(b => !branchId || String(b.id) === String(branchId));
        const categories = response.data.data.filter(c => c.is_active);
        setOptions({ branches, categories });
        if (branches.length === 1) setValues(v => ({ ...v, branch: String(branches[0].id) }));
      }).catch(err => { if (!signal.aborted) setError(errorText(err)); });
    return () => controller.abort();
  }, [branchId, entry, requesting]);

  const field = (name, isRequired = true) => ({
    name, isRequired, value: values[name] ?? "",
    onChange: event => setValues({ ...values, [name]: event.target.value }),
  });

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      if (category) await api.post(E.EXPENSE_CATEGORIES, { name: values.name });
      else if (pay) await api.post(E.PAY_EXPENSE(row.id), { payment_method: values.payment_method, payment_reference: values.payment_reference });
      else if (mode === "stop") await api.patch(E.RECURRING_EXPENSES, { id: row.id });
      else if (mode === "approve") await api.post(E.APPROVE_EXPENSE(row.id));
      else if (mode === "cancel") await api.post(E.CANCEL_EXPENSE(row.id), { cancellation_reason: values.reason });
      else {
        if (file && file.size > 10 * 1024 * 1024) throw new RangeError("Select a bill up to 10 MB.");
        let id = values.category;
        if (id.startsWith("new:")) {
          const { data } = await api.post(E.EXPENSE_CATEGORIES, { name: id.slice(4) });
          id = String(data.data.id);
          setOptions(prev => ({ ...prev, categories: [...prev.categories, data.data] }));
          setValues(prev => ({ ...prev, category: id }));
        }
        const body = { category: id, ...(!requesting && { branch: values.branch }), title: values.title, amount: values.amount };
        if (recurring) {
          await api.post(E.RECURRING_EXPENSES, { ...body, start_date: values.start_date,
            end_date: values.end_date || null, frequency: values.frequency });
        } else {
          const payload = new FormData();
          Object.entries(body).forEach(([key, value]) => payload.append(key, value));
          for (const key of ["expense_date", "payment_method", "payment_reference", "notes"]) {
            if (values[key]) payload.append(key, values[key]);
          }
          if (file) payload.append("file", file);
          await api.post(E.EXPENSES, payload);
        }
      }
      toast({ title: requesting ? "Request sent to the retailer owner" : "Saved successfully", status: "success" });
      onSaved();
      close();
    } catch (err) {
      setError(err instanceof RangeError ? err.message : errorText(err));
      setSaving(false);
    }
  }

  return <AppModal isOpen title={action} size={{ base: "sm", md: entry ? "xl" : "md" }}
    onClose={saving ? () => {} : close} footer={<>
      <Button variant="ghost" isDisabled={saving} onClick={close}>Close</Button>
      <AccentButton type="submit" form="expense-form" isLoading={saving}
        isDisabled={entry && (!options || (!requesting && !options.branches.length))}>{action}</AccentButton>
    </>}>
    <Stack as="form" id="expense-form" spacing={4} onSubmit={submit}>
      {row && <Text>{row.title} · {row.branch_name} · ₹{pay ? row.remaining_amount : row.amount}</Text>}
      {category && <TextInput label="Category name" maxLength={100} {...field("name")} />}
      {mode === "cancel" && <TextInput label="Reason for cancellation" {...field("reason")} />}
      {mode === "stop" && <Text>Future expenses will stop. Existing records will stay unchanged.</Text>}
      {entry && !options && !error && <Text>Loading branches and categories…</Text>}
      {entry && options && <>
        {!requesting && !options.branches.length && <Alert status="warning">An active branch is required.</Alert>}
        <Text fontSize="sm">Enter operating costs here. Record medicine purchases in Purchases.</Text>
        <SimpleGrid columns={{ base: 1, md: 2 }} gap={4}>
          {requesting ? <Alert status="info">Your assigned branch will be used. The retailer owner will be notified.</Alert> :
          <SelectInput label="Branch" {...field("branch")}>
            <option value="">Choose branch</option>
            {options.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </SelectInput>}
          <SelectInput label="Category" {...field("category")}>
            <option value="">Choose category</option>
            {options.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            {defaults.filter(name => !options.categories.some(c => c.name.toLowerCase() === name.toLowerCase()))
              .map(name => <option key={name} value={"new:" + name}>{name} (new)</option>)}
          </SelectInput>
          <TextInput label="Expense title" maxLength={200} {...field("title")} />
          <TextInput label="Total amount (₹)" type="number" min="0.01" step="0.01" {...field("amount")} />
          {recurring ? <>
            <SelectInput label="Repeat" {...field("frequency")}>
              {["weekly", "monthly", "quarterly", "yearly"].map(f => <option value={f} key={f}>{f}</option>)}
            </SelectInput>
            <TextInput label="First expense" type="date" min={today} {...field("start_date")} />
            <TextInput label="End date" type="date" min={values.start_date} {...field("end_date", false)} />
          </> : <TextInput label="Expense date" type="date" max={today} {...field("expense_date")} />}
        </SimpleGrid>
        {recurring && <Text fontSize="sm">Each due date posts an approved expense awaiting payment.</Text>}
      </>}
      {(pay || (mode === "expense" && !requesting)) && <>
        <SelectInput label="Payment" {...field("payment_method", pay)}>
          {!pay && <option value="">Pay later</option>}
          {Object.entries(methods).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </SelectInput>
        {values.payment_method && <TextInput label="Payment reference" maxLength={150} {...field("payment_reference", false)} />}
      </>}
      {mode === "expense" && <>
        <TextInput label="Notes" {...field("notes", false)} />
        <Text as="label" fontSize="sm">Attach bill · PDF or image up to 10 MB
          <Input type="file" py={1} accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={e => setFile(e.target.files[0])} />
        </Text>
      </>}
      {error && <Alert status="error">{error}</Alert>}
    </Stack>
  </AppModal>;
}
