// Server controls labels, order and visibility. Only link to registered role routes.
export function resolveMenu(items, registered) {
  if (!Array.isArray(items)) throw new Error("Invalid sidebar response");
  return items.flatMap(item => {
    const local = registered.find(entry => entry.id === item?.id);
    if (!local || typeof item.label !== "string" || !item.label.trim()) return [];
    const entry = { ...local, label: item.label, disabled: Boolean(local.disabled || item.disabled) };
    if (local.children) {
      entry.children = resolveMenu(item.children, local.children);
      return entry.children.length ? [entry] : [];
    }
    return local.path && local.path === item.path ? [entry] : [];
  });
}
