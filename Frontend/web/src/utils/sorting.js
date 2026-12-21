export const compareText = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
}).compare;
