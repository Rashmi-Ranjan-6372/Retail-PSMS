export const conditions = { room: "Room temperature", cold: "Refrigerated", restricted: "Restricted" };
export const holds = { damaged: "Damaged", expired: "Expired", recalled: "Recalled" };

export function directQuantities(allocations) {
  const used = new Map();
  for (const { location, quantity } of allocations) used.set(location, (used.get(location) || 0) + quantity);
  return used;
}

export function receiptPlan(data, lines) {
  if (!data?.settings?.enabled) return [];
  const used = directQuantities(data.allocations);
  const parents = new Set(data.locations.filter(loc => loc.is_active).map(loc => loc.parent));
  const products = new Map();
  const batches = new Map();
  function remember(product, batch, location) {
    if (!products.has(product)) products.set(product, new Set());
    products.get(product).add(location);
    batches.set(product + "/" + batch, location);
  }
  for (const row of data.allocations) remember(row.product, row.batch_no, row.location);
  return lines.map(line => {
    const product = Number(line.product);
    const loose = line.loose_sale_allowed === "true";
    const unit = loose ? "pieces" : "packs";
    const quantity = (Number(line.qty || 0) + Number(line.free_qty || 0)) * (loose ? Number(line.units_per_pack || 1) : 1);
    const preferred = data.settings.suggest_preferred_location && data.preferences.find(p => p.product === product)?.location;
    const existing = batches.get(product + "/" + line.batch_no);
    const options = data.locations.filter(loc => loc.is_active && !loc.receiving_blocked && !loc.quarantine &&
      loc.storage === (line.storage || "room") && (!loc.capacity && loc.refill_at == null || loc.capacity_unit === unit) &&
      (!existing || data.settings.allow_split_allocations || existing === loc.id)
    ).map(loc => {
      const stored = used.get(loc.id) || 0;
      const free = loc.capacity ? loc.capacity - stored : Infinity;
      const rank = loc.id === existing ? 0 : loc.id === preferred ? 1 : products.get(product)?.has(loc.id) ? 2 :
        parents.has(loc.id) ? 5 : !stored ? 3 : 4;
      return { ...loc, free, rank };
    }).filter(loc => loc.free >= quantity).sort((a,b) => a.rank - b.rank || a.free - b.free);
    const best = options.find(loc => loc.rank < 4);
    const selected = line.location === undefined ? best : options.find(loc => loc.id === Number(line.location));
    if (selected) {
      used.set(selected.id, (used.get(selected.id) || 0) + quantity);
      remember(product, line.batch_no, selected.id);
    }
    return { options, selected, best, unit, quantity };
  });
}
