export function stockLevelStyles(available, low) {
  const tone = !available ? "red" : low ? "yellow" : "green";
  return { fontWeight: "bold", color: tone + ".800", _dark: { color: tone + ".200" } };
}
