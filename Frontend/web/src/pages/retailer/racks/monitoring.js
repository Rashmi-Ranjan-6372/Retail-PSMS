import { daysToExpiry, localDay } from "../../../utils/reporting.js";

export const states = {
  empty: { label: "Empty", color: "gray", dot: "#94a3b8" },
  occupied: { label: "Occupied", color: "green", dot: "#16a34a" },
  reserved: { label: "Reserved", color: "blue", dot: "#3182ce" },
  soon: { label: "Near expiry", color: "orange", dot: "#ea850c" },
  expired: { label: "Expired", color: "red", dot: "#dc3545" },
  review: { label: "Check count", color: "purple", dot: "#9061d9" },
};

export function monitorLocations(data, today = localDay(new Date())) {
  const nodes = new Map(data.locations.filter(item => item.is_active).map(item => [
    item.id, { ...item, children: [], stock: [], batches: new Map() },
  ]));
  for (const node of nodes.values()) nodes.get(node.parent)?.children.push(node);
  for (const batch of data.batches) {
    for (const placement of batch.placements) {
      let node = nodes.get(placement.location);
      while (node) {
        node.stock.push({ batch, placement });
        const previous = node.batches.get(batch.id);
        node.batches.set(batch.id, { batch, qty: (previous?.qty ?? 0) + placement.quantity });
        node = nodes.get(node.parent);
      }
    }
  }
  for (const node of nodes.values()) {
    const flags = new Set();
    for (const { batch, qty } of node.batches.values()) {
      if (batch.remaining < 0) flags.add("review");
      const days = daysToExpiry(batch.expiry_date, today);
      if (days < 0) flags.add("expired");
      else if (days <= 30) flags.add("soon");
      // Reserved units must be present only if they cannot all fit elsewhere.
      if (batch.remaining >= 0 && batch.reserved_qty > batch.quantity - qty) flags.add("reserved");
    }
    node.flags = flags;
    node.state = ["review", "expired", "soon", "reserved"].find(key => flags.has(key))
      ?? (node.stock.length ? "occupied" : "empty");
    node.hasReservation = flags.has("reserved");
  }
  return [...nodes.values()];
}

export function matchesLocation(node, term) {
  if ([node.full_code, node.name].some(value => value?.toLowerCase().includes(term))) return true;
  if (node.children.some(child => matchesLocation(child, term))) return true;
  return node.stock.some(({ batch }) => [batch.product_name, batch.batch_no]
    .some(value => value?.toLowerCase().includes(term)));
}

export function matchesStatus(node, key) {
  if (key === "occupied") return node.stock.length > 0;
  return node.state === key || node.flags.has(key);
}

export function assignedQuantity(node) {
  const totals = new Map();
  for (const { batch, qty } of node.batches.values()) {
    const unit = batch.unit || "units";
    totals.set(unit, (totals.get(unit) ?? 0) + qty);
  }
  return [...totals].map(([unit, qty]) => {
    const label = qty === 1 ? ({ packs: "pack", pieces: "piece", units: "unit" }[unit] ?? unit) : unit;
    return qty + " " + label;
  }).join(" · ") || "Empty";
}

// Ancestors carry rolled-up stock. Only report the physical placement once.
export function locateStock(nodes, term, matching = null) {
  if (!term) return [];
  const results = [];
  const byId = new Map(nodes.map(node => [node.id, node]));
  for (const node of nodes) {
    let scope = node;
    while (scope && matching && !matching.has(scope.id)) scope = byId.get(scope.parent);
    if (!scope) continue;
    for (const { batch, placement } of node.stock) {
      if (placement.location !== node.id) continue;
      if ([batch.product_name, batch.batch_no].some(text => text?.toLowerCase().includes(term))) {
        results.push({ node, batch, placement });
      }
    }
  }
  return results;
}
