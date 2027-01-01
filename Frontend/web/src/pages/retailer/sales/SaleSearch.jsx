import PickLocations from "./PickLocations";
import { useId, useState } from "react";
import MatchText from "../../../components/common/search/MatchText";
import { Box, Text } from "@chakra-ui/react";
import { TextInput } from "../../../components/common";
import { checkoutMobile, customerMatches, productMatches } from "./catalog";

export default function CustomerSearch({ customers, branch, query, onChange }) {
  const mobile = checkoutMobile(query);
  const matches = customerMatches(customers, branch, query).slice(0, 20);
  const rows = query.trim() ? matches : [null, ...matches];
  const title = row => row ? row.name + " · " + row.mobile : "Walk-in · full payment";
  function changeCustomer(text, selectedId) {
    const number = checkoutMobile(text);
    const existing = number && customerMatches(customers, branch, number)
      .find(row => checkoutMobile(row.mobile) === number);
    if (existing) onChange(title(existing), String(existing.customer.id));
    else onChange(text, selectedId);
  }
  return <SaleSearch name="customer" label="Customer name or mobile" placeholder="Walk-in · full payment"
    rows={rows} title={title} query={query} onChange={changeCustomer} noun="customers" emptyText={mobile && "New customer"}
    getValue={row => row ? String(row.customer.id) : ""} />;
}

export function ProductSearch({ choices, lines, query, onChange }) {
  const rows = productMatches(choices, lines, query);
  return <SaleSearch name="product" label="Add product" placeholder="Search by name and press Enter"
    rows={rows} title={row => row.name + " · " + row.available + " available"}
    query={query} onChange={onChange} noun="products" getValue={row => row.id} quickAdd />;
}

export function SaleSearch({ name, label, placeholder, rows, title, query, onChange, noun, getValue, quickAdd, emptyText }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  function select(row) {
    onChange(row ? title(row) : "", getValue(row));
    setOpen(false);
    setIndex(-1);
  }
  function keyDown(event) {
    if (event.nativeEvent.isComposing) return;
    if (quickAdd && event.key === "Enter" && !open) {
      event.preventDefault();
      setOpen(true);
      return;
    }
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (rows.length) select(rows[index] ?? rows[0]);
    } else if (["ArrowDown", "ArrowUp"].includes(event.key) && rows.length) {
      event.preventDefault();
      setOpen(true);
      const next = event.key === "ArrowDown" ? (index + 1) % rows.length : index <= 0 ? rows.length - 1 : index - 1;
      setIndex(next);
      requestAnimationFrame(() => document.getElementById(id + next)?.scrollIntoView({ block: "nearest" }));
    }
  }
  return <Box minW={0}>
    <TextInput type="search" name={name} role="combobox" label={label} autoFocus={quickAdd}
      placeholder={placeholder} value={query} autoComplete="off"
      aria-expanded={open} aria-controls={id} aria-autocomplete="list"
      aria-activedescendant={open && index >= 0 ? id + index : undefined}
      onFocus={event => { event.target.select(); setOpen(!quickAdd || !!query); setIndex(-1); }}
      onClick={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={keyDown}
      onChange={event => { onChange(event.target.value, ""); setIndex(-1); setOpen(true); }} />
    {open && <Box id={id} role="listbox" aria-label={noun} mt={1} borderWidth="1px"
      borderRadius="md" maxH="155px" overflowY="auto">
      {rows.map((row, i) => <Box key={row?.id ?? "walk-in"} role="option" id={id + i}
        aria-selected={i === index} px={3} py={2} cursor="pointer" fontSize="sm"
        bg={i === index ? "var(--app-primary-bg)" : undefined} _hover={{ bg: "var(--app-primary-bg)" }}
        onMouseDown={event => event.preventDefault()} onClick={() => select(row)}>
        {quickAdd ? <MatchText query={query}>{title(row)}</MatchText> : title(row)}
        {quickAdd && row.batches?.[0]?.pick_locations && <PickLocations
          label={"First batch " + row.batches[0].batch_no} picks={row.batches[0].pick_locations}
          unit={row.batches[0].loose_sale_allowed ? "piece" : "pack"} />}
      </Box>)}
      {!rows.length && <Text p={2} role="status" fontSize="sm">{emptyText || "No matching " + noun}</Text>}
    </Box>}
    {!quickAdd && !open && !query && <Text mt={1} fontSize="xs">Enter a new 10-digit mobile number to add a customer, or leave blank for a fully paid walk-in sale.</Text>}
  </Box>;
}
