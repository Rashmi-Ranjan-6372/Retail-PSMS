import { useEffect, useRef } from "react";
import { VisuallyHidden, usePrefersReducedMotion } from "@chakra-ui/react";

// Keep the original formatted amount for screen readers and the final frame.
export default function StatValue({ value }) {
  const output = useRef(null);
  const reduced = usePrefersReducedMotion();
  const text = typeof value === "number" || typeof value === "string" ? String(value) : "";
  const match = text.match(/^([₹$€£+−\s-]*)(\d[\d,]*)(\.\d+)?(%)?$/);
  const [, prefix, integer, fraction = "", suffix = ""] = match || [];
  const amount = match ? Number((integer + fraction).replaceAll(",", "")) : NaN;
  const animate = !reduced && amount > 0 && amount < 1e12 && fraction.length <= 7;

  useEffect(() => {
    if (!animate) return;
    const digits = Math.max(0, fraction.length - 1);
    const format = new Intl.NumberFormat("en-IN", {
      useGrouping: integer.includes(","), minimumFractionDigits: digits, maximumFractionDigits: digits,
    });
    const node = output.current;
    const start = performance.now();
    let frame;
    function draw(now) {
      const progress = Math.min(1, Math.max(0, now - start) / 550);
      node.textContent = progress === 1 ? text :
        prefix + format.format(amount * (1 - (1 - progress) ** 3)) + suffix;
      if (progress < 1) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [amount, animate, fraction, integer, prefix, suffix, text]);

  if (!animate) return value;
  return <>
    <VisuallyHidden userSelect="none">{text}</VisuallyHidden>
    <span aria-hidden="true" ref={output} style={{ fontVariantNumeric: "tabular-nums" }} />
  </>;
}
