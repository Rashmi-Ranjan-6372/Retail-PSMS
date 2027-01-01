export const defaults = {
  enabled: false, default_layout: "shelf", suggest_preferred_location: true,
  require_location_on_receipt: false, allow_split_allocations: true,
  show_location_at_pos: true, show_location_in_stock: true,
};

export function batchRows(batches, allocations, branch) {
  const byBatch = new Map();
  for (const item of allocations) {
    if (item.branch !== branch) continue;
    if (!byBatch.has(item.batch)) byBatch.set(item.batch, []);
    byBatch.get(item.batch).push(item);
  }
  return batches.filter(item => item.branch === branch).map(batch => {
    const placements = byBatch.get(batch.id) ?? [];
    const assigned = placements.reduce((sum, item) => sum + item.quantity, 0);
    return {
      ...batch, placements, remaining: batch.quantity - assigned,
      unit: batch.loose_sale_allowed ? "pieces" : "packs",
      locations: placements.map(item => item.location_code).join(", "),
    };
  });
}

export function placementOptions(batch, data, from) {
  const source = batch.placements.find(item => item.location === from);
  const limit = from == null ? batch.remaining : source?.quantity ?? 0;
  const preferred = data.settings.suggest_preferred_location &&
    data.preferences.find(item => item.product === batch.product)?.location;
  const destinations = batch.remaining < 0 ? [] : data.locations.filter(item => item.is_active && !item.receiving_blocked && item.id !== from);
  const suggestion = destinations.find(item => item.id === preferred && !item.quarantine);
  return { limit, destinations, suggestion };
}

export function movementError(batch, settings, from, to, quantity, limit) {
  if (from === to) return "Select a different destination.";
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > limit)
    return "Enter a whole number between 1 and " + limit + ".";
  if (batch.remaining < 0 && (to != null || quantity < Math.min(limit, -batch.remaining)))
    return "Release the excess quantity or clear this location first.";
  if (!settings.allow_split_allocations && to != null &&
    batch.placements.some(item => item.location !== to && (item.location !== from || item.quantity > quantity)))
    return "Splitting is disabled. Move all units together or use the existing location.";
  return "";
}

export function nextCode(locations, kind, parent) {
  if (kind === "rack") {
    const highest = locations.reduce((max, item) => {
      const match = item.parent == null && /^R-?([0-9]+)$/.exec(item.code);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    return "R-" + (highest + 1);
  }
  const prefix = { shelf: "S", bin: "B" }[kind];
  const used = new Set(locations.filter(item => item.parent === parent).map(item => item.code));
  let i = 1;
  while (used.has(prefix + String(i).padStart(2, "0"))) i++;
  return prefix + String(i).padStart(2, "0");
}
