export const stockTrack = {
  mt: 1, h: "6px", rounded: "full", overflow: "hidden", bg: "var(--app-border)",
};

export function stockLevelStyles(available, low) {
  const tone = !available ? "red" : low ? "yellow" : "green";
  return {
    amount: { fontWeight: "bold", color: tone + ".800", _dark: { color: tone + ".200" } },
    fill: { h: "full", bg: tone + ".500", transition: "width .35s ease" },
  };
}
