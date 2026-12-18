// Preserve decimal points, release forms and combination strengths. Never fuzzy-match.
const normalize = text => text.trim().toLowerCase().replace(/\s+/g, " ")
  .replace(/(\d) (mg|mcg|ml|g)\b/g, "$1$2");

export function reviewPrescription(text, catalog, products, lines, handwriting = false) {
  const names = new Map();
  for (const product of catalog) {
    const key = normalize(product.name);
    if (!names.has(key)) names.set(key, []);
    names.get(key).push(product);
  }
  const used = new Set(lines.map(line => String(line.product).split(":")[0]));
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(raw => {
    if (raw.startsWith("[Unclear")) return { raw, issue: "Verify this line against the original prescription." };
    const entry = raw.replace(/^\d+[.)]\s+/, "");
    const qty = entry.match(/\s+qty\.?\s*:?\s*([1-9]\d*)$/i);
    const matches = names.get(normalize(qty ? entry.slice(0, qty.index) : entry)) || [];
    if (!matches.length) return { raw, unmatched: !handwriting, issue: "No exact match. Check spelling and strength." };
    if (matches.length > 1) return { raw, issue: "Multiple products match. Select manually." };
    const match = matches[0];
    const id = String(match.id);
    if (used.has(id)) return { raw, issue: "Repeated or already on bill. Check the total quantity." };
    used.add(id);
    return medicineRow(match, products, raw, handwriting ? "" : qty?.[1] || "");
  });
}

export function stockIssue(row, products) {
  if (row.issue) return row.issue;
  const product = products.get(row.product);
  if (!product) return "Choose a selling unit.";
  if (!/^[1-9]\d*$/.test(row.qty)) return "Enter a whole quantity.";
  if (Number(row.qty) > product.available) return "Insufficient stock. Only " + product.available + " available.";
  return "";
}

export function medicineRow(match, products, raw = "", qty = "") {
  const id = String(match.id);
  const choices = [products.get(id), products.get(id + ":piece")].filter(Boolean);
  if (!choices.length) return { raw, match, unavailable: true, issue: "Not available at this branch." };
  return { raw, match, choices, product: choices.length === 1 ? choices[0].id : "", qty, selected: false };
}

export function reviewGroups(rows, products) {
  const unavailable = [];
  const unresolved = [];
  let unmatched = 0;
  for (const row of rows) {
    if (row.unmatched) unmatched++;
    else if (row.unavailable || (row.product && Number(row.qty) > products.get(row.product)?.available)) {
      unavailable.push(row);
    } else if (row.issue) unresolved.push(row);
  }
  return { unavailable, unresolved, unmatched };
}

export function catalogMatches(query, catalog, rows, lines) {
  const term = normalize(query);
  if (!term) return [];
  const used = new Set(lines.map(line => String(line.product).split(":")[0]));
  for (const row of rows) if (row.match) used.add(String(row.match.id));
  return catalog.filter(item => !used.has(String(item.id)) && normalize(item.name).includes(term)).slice(0, 20);
}
