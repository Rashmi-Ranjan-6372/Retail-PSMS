import PickLocations from "./PickLocations";
import { Alert, Flex, Stack, Text } from "@chakra-ui/react";
import { TextInput } from "../../../components/common";
import SearchableSelect from "../../../components/common/inputs/SearchableSelect";
import { money } from "../../shared/reports/metrics";

export function ReplacementFields({ products, field, form }) {
  const product = products.get(form.replacement);
  const choices = Array.from(products.values(), row => ({
    value: row.id, label: row.name + " · " + row.available + " available",
  }));
  return <Stack spacing={4} borderTopWidth="1px" pt={4}>
    <Text fontWeight="bold">Replacement from this branch</Text>
    {choices.length ? <SearchableSelect label="Replacement product" placeholder="Search available products"
      options={choices} value={form.replacement || ""}
      onChange={value => field("replacement").onChange({ target: { value } })} />
      : <Alert status="info">No sellable replacements in this branch.</Alert>}
    {product?.prescriptionRequired && <Alert status="warning">Verify the prescription before exchanging this product.</Alert>}
    {product && <TextInput label="Replacement quantity" type="number" min={1} step={1}
      max={product.available} {...field("replacementQty")} />}
  </Stack>;
}

export function ExchangeReview({ review, sale, product }) {
  const item = sale.items.find(row => row.id === review.item);
  return <Stack spacing={3}>
    <Text fontWeight="bold">{sale.invoice_no} · {sale.customer_name || "Walk-in"} · {sale.branch_name}</Text>
    <Text>Return {review.qty} × {item.product_name} · Batch {item.batch_no} · {review.restock ? "Restock" : "Do not restock"}</Text>
    <Text fontWeight="bold">Replacement · {product.name}</Text>
    {review.batches.map(batch => <Flex key={batch.id} wrap="wrap" justify="space-between" gap={2}>
      <Text>Batch {batch.name}</Text><Text>{batch.qty} × {money(batch.price)}</Text>
      <PickLocations picks={batch.picks} unit={product.batches[0].loose_sale_allowed ? "piece" : "pack"} />
    </Flex>)}
    <Stack borderTopWidth="1px" pt={3}>
      {[["Return value", review.value], ["Applied to original balance", review.debt_reduction],
        ["Replacement price", review.price], ["Exchange credit", review.credit]].map(([label, value]) =>
        <Flex key={label} justify="space-between" gap={2}><Text>{label}</Text><Text>{money(value)}</Text></Flex>)}
    </Stack>
    <Alert status="info" fontWeight="bold">
      {Number(review.collect) > 0 ? "Collect " + money(review.collect) + " · " + review.payment_method.replace("_", " ")
        : Number(review.refund) > 0 ? "Refund " + money(review.refund) : "Even exchange · No payment required"}
    </Alert>
    <Text fontSize="sm">Confirming records the return and creates a new invoice. Handle any payment or refund separately.</Text>
  </Stack>;
}
