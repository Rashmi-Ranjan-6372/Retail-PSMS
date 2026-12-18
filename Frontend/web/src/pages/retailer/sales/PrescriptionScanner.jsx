import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Checkbox, Flex, Input, Select, Stack, Text, Textarea } from "@chakra-ui/react";
import InvoiceScanner from "../purchases/InvoiceScanner";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { AppModal } from "../../../components/common";
import { SaleSearch } from "./SaleSearch";
import { catalogMatches, medicineRow, reviewGroups, reviewPrescription, stockIssue } from "./prescription";

export default function PrescriptionScanner({ branch, products, lines, close, back, onAdd, children }) {
  const [visionAvailable, setVisionAvailable] = useState(null);
  const [handwriting, setHandwriting] = useState(false);
  const [scan, setScan] = useState(null);
  const [text, setText] = useState("");
  const [previousRows, setPreviousRows] = useState(null);
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    api.get(ENDPOINTS.PRESCRIPTION_SCAN, { signal: controller.signal })
      .then(({ data }) => setVisionAvailable(data.vision_available === true))
      .catch(() => { if (!controller.signal.aborted) setVisionAvailable(false); });
    return () => {
      controller.abort();
      request.current?.abort();
    };
  }, []);

  function check(data, value) {
    setQuery("");
    const checked = reviewPrescription(value, data.products, products, lines, data.use_vision);
    const ids = new Set(checked.map(row => row.match?.id));
    const manual = previousRows?.filter(row => !row.raw && !ids.has(row.match.id)) || [];
    setRows([...manual, ...checked]);
    setPreviousRows(null);
  }

  function receive(data) {
    setScan(data);
    setText(data.text);
    setError("");
    check(data, data.text);
  }

  function rescan() {
    setScan(null);
    setRows(null);
    setPreviousRows(null);
    setText("");
    setHandwriting(false);
  }

  async function upload(event) {
    const files = Array.from(event.target.files);
    if (!files.length) return;
    event.target.value = "";
    setError("");
    setScan(null);
    setText("");
    if (files.length > 5 || files.reduce((sum, file) => sum + file.size, 0) > 15 * 1024 * 1024) {
      setError("Choose up to five pages totaling 15 MB or less.");
      return;
    }
    const body = new FormData();
    body.append("branch", branch);
    body.append("use_vision", String(handwriting));
    files.forEach(file => body.append("pages", file));
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const { data } = await api.post(ENDPOINTS.PRESCRIPTION_SCAN, body, { signal: controller.signal });
      receive(data);
    } catch (err) {
      if (!controller.signal.aborted) setError(err.response?.data?.detail || "Scan failed. Retry or enter the products manually.");
    } finally {
      setBusy(false);
    }
  }

  function change(index, fields) {
    setRows(current => current.map((row, i) => i === index ? { ...row, selected: false, ...fields } : row));
  }
  const selected = rows?.filter(row => row.selected && !stockIssue(row, products)) || [];
  const { unavailable, unresolved, unmatched } = reviewGroups(rows || [], products);
  const recognized = rows?.some(row => row.match);
  const suggestions = rows ? catalogMatches(query, scan.products, rows, lines) : [];
  function add() {
    if (!selected.length) return;
    onAdd(selected.map(({ product, qty }) => ({ product, qty })));
    close();
  }

  return <AppModal isOpen title={rows ? "Review medicines" : "Automatic sale"} size="3xl" onClose={close}
    footer={<Flex gap={2} wrap="wrap">
      <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
      {!rows && <Button type="button" variant="outline" onClick={back}>Back</Button>}
      {rows ? <>
        <Button type="button" variant="outline" onClick={() => { setPreviousRows(rows); setRows(null); }}>Edit text</Button>
        <Button type="button" colorScheme="teal" isDisabled={!selected.length} onClick={add}>
          Add selected to bill ({selected.length})
        </Button>
      </> : <Button type="button" colorScheme="teal" isDisabled={!scan || !text.trim()}
        onClick={() => check(scan, text)}>Check availability</Button>}
    </Flex>}>
    <Stack spacing={3}>
      {!rows ? <>
        {children}
        {!scan && <>
          <Checkbox isChecked={handwriting} isDisabled={!visionAvailable || busy}
            onChange={event => { setHandwriting(event.target.checked); setError(""); }}>
            Read handwriting with AI · Send prescription images to OpenAI
          </Checkbox>
          {visionAvailable === false && <Text fontSize="sm">Handwriting recognition is unavailable. Ask the administrator to configure the OpenAI API key.</Text>}
          {handwriting && <Alert status="warning">Only share authorized pages. Crop out patient details first. Verify every line against the original and enter quantities yourself.</Alert>}
        </>}
        {!scan && !busy && <InvoiceScanner key={String(handwriting)} prescription handwriting={handwriting} branch={branch} onResult={receive} />}
        {!scan && <>
          <Text fontWeight="bold">Upload from this device</Text>
          <Text>{handwriting ? "Use a sharp, well-lit photo with all medicine lines visible." : "Local OCR works best on clear, upright printed English pages."}</Text>
          <Input type="file" aria-label="Prescription pages" multiple accept="image/jpeg,image/png,image/webp,application/pdf"
            isDisabled={!branch || busy} py={1} onChange={upload} />
          <Text fontSize="sm">JPG, PNG, WebP or PDF · Up to 5 pages, 15 MB total. This app does not retain uploaded images. Phone scans temporarily store encrypted text for transfer.</Text>
        </>}
        {busy && <Text role="status">Reading prescription…</Text>}
        {error && <Alert status="error">{error}</Alert>}
        {scan && <>
          <Flex align="center" justify="space-between" gap={2}>
            <Text fontWeight="bold">{scan.use_vision ? "Handwriting review" : "Printed text review"}</Text>
            <Button type="button" size="sm" variant="outline" onClick={rescan}>Scan again</Button>
          </Flex>
          {scan.use_vision && <Alert status="warning">AI may omit or misread medicines. Compare names, strengths and the number of lines with the original. Resolve unclear text manually.</Alert>}
          <Text as="label" htmlFor="rx-text" fontWeight="semibold">Check the text against the original</Text>
          <Text fontSize="sm">Keep one medicine per line with its exact name and strength. Remove patient details and instructions. {scan.use_vision ? "Enter quantities on the next screen." : "Only an explicit “Qty” is read as quantity."}</Text>
          <Text fontSize="sm">Rechecking scanned lines resets their quantities and selections.</Text>
          <Textarea id="rx-text" rows={9} value={text} onChange={e => setText(e.target.value)} />
        </>}
      </> : <>
        {!recognized && <Alert status="warning" role="alert">
          <Box>
            <Text fontWeight="bold">No medicines reliably matched</Text>
            <Text>Stock could not be checked. Search below using the original prescription or scan a clear close-up of the medicine list.</Text>
            {!scan.use_vision && <Text fontSize="sm">Printed text mode was used. {visionAvailable
              ? "For handwriting, scan again with handwriting recognition enabled."
              : "Handwriting recognition is unavailable on this server."}</Text>}
          </Box>
        </Alert>}
        {unavailable.length > 0 && <Alert status="warning" role="alert">
          <Box>
            <Text fontWeight="bold">Unavailable or insufficient stock ({unavailable.length})</Text>
            {unavailable.map(row => <Flex key={row.match.id} align="center" gap={2}>
              <Text>{row.match.name} — {stockIssue(row, products)}</Text>
              {!row.raw && row.unavailable && <Button type="button" size="xs" onClick={() => setRows(rows.filter(item => item !== row))}>Remove</Button>}
            </Flex>)}
            {rows.some(row => !stockIssue(row, products)) && <Text>Continue with only the available medicines?</Text>}
          </Box>
        </Alert>}
        {unresolved.length > 0 && <Box>
          <Text fontWeight="semibold">Needs verification ({unresolved.length})</Text>
          {unresolved.map((row, i) => <Text key={i} fontSize="sm">{row.raw} — {row.issue}</Text>)}
        </Box>}
        <Flex align="center" justify="space-between" wrap="wrap" gap={2}>
          <Text fontSize="sm">{scan.use_vision ? "AI handwriting" : "Printed text"} · {unmatched} unmatched text lines</Text>
          <Button type="button" size="sm" variant="outline" onClick={rescan}>Scan again</Button>
        </Flex>
        <Box as="details">
          <Box as="summary" cursor="pointer" fontSize="sm">Show scanned text</Box>
          <Text whiteSpace="pre-wrap" overflowWrap="anywhere" maxH="12rem" overflowY="auto" fontSize="sm">{text}</Text>
        </Box>
        <Text fontSize="sm">The scan may miss medicines or misread strengths. Compare every line with the original. Search for missing items and tick only verified products.</Text>
        <SaleSearch name="prescription-product" label="Search medicine catalogue" placeholder="Enter medicine name or strength"
          query={query} rows={suggestions} quickAdd noun="medicines" emptyText="No additional matches"
          title={item => [item.name, item.manufacturer].filter(Boolean).join(" · ")} getValue={item => item.id}
          onChange={(value, id) => {
            const match = suggestions.find(item => item.id === id);
            setQuery(match ? "" : value);
            if (match) setRows(current => [medicineRow(match, products), ...current]);
          }} />
        {rows.map((row, index) => {
          if (row.issue) return null;
          const product = products.get(row.product);
          const unit = product?.batches[0].loose_sale_allowed ? "pieces" : "packs";
          return <Stack key={index} borderWidth="1px" borderRadius="lg" p={3} spacing={2}>
            {row.raw ? <Text fontSize="sm">Scanned line · {row.raw}</Text> :
              <Button type="button" size="xs" alignSelf="end" onClick={() => setRows(rows.filter(item => item !== row))}>Remove</Button>}
            <Text fontWeight="semibold">{row.match.name} · {row.match.manufacturer}</Text>
            <Flex gap={2} align="center" wrap="wrap">
              {row.choices.length > 1 && <Select maxW="12rem" aria-label={"Selling unit for " + row.match.name}
                value={row.product} onChange={e => change(index, { product: e.target.value, qty: "" })}>
                <option value="">Choose unit</option>
                {row.choices.map(choice => <option key={choice.id} value={choice.id}>{choice.name}</option>)}
              </Select>}
              {product && <>
                <Text>{product.available} {unit} available</Text>
                <Input type="number" placeholder="Qty" aria-label={"Quantity for " + row.match.name}
                  min={1} step={1} max={product.available} w="6rem" value={row.qty}
                  onChange={e => change(index, { qty: e.target.value })} />
              </>}
            </Flex>
            {!row.qty && product && <Text fontSize="sm">Enter a quantity to verify this item.</Text>}
            <Checkbox isChecked={row.selected} isDisabled={Boolean(stockIssue(row, products))}
              onChange={e => change(index, { selected: e.target.checked })}>Verified · Include in bill</Checkbox>
          </Stack>;
        })}
      </>}
    </Stack>
  </AppModal>;
}
