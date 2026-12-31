// Group related fields on screen without changing the print or CSV schema.
export function reportColumns(columns) {
  const pairs = [
    ["product_name", "batch_no"], ["product", "batch_no"],
    ["branch_name", "supplier_name"], ["branch", "supplier"],
    ["customer_name", "branch_name"], ["customer", "branch"],
    ["transaction_no", "invoice_number"], ["return_no", "sales_no"],
    ["receipt_no", "reference_no"], ["payment_no", "reference_no"],
    ["transaction_no", "reference_no"], ["title", "expense_number"],
    ["method", "payment_reference"], ["branch_name", "category_name"],
  ];
  const secondary = new Map();
  const used = new Set();
  for (const [main, detail] of pairs) {
    if (!columns[main] || !columns[detail] || used.has(main) || used.has(detail)) continue;
    secondary.set(main, detail);
    used.add(main);
    used.add(detail);
  }
  const details = new Set(secondary.values());
  const result = [];
  for (const [accessor, Header] of Object.entries(columns)) {
    if (details.has(accessor)) continue;
    result.push({ accessor, Header });
    const detail = secondary.get(accessor);
    if (detail) result.push({ accessor: detail, Header: columns[detail], secondaryOf: accessor });
  }
  return result;
}
