import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { Box, Button, Checkbox, Fade, Flex, Grid, IconButton, Input, Stack, Text, usePrefersReducedMotion, useToast } from "@chakra-ui/react";
import { FaCalculator, FaHistory, FaTimes, FaCopy, FaGripVertical } from "react-icons/fa";
import { colors } from "../../../styles/common/colors";
import { notificationButton } from "../../../styles/components/buttons";
import { layoutScale } from "../../../styles/components/layout/layout";
import { businessResult, initial, press } from "./calculatorUtils";
import "./calculator.css";

const keys = ["AC", "±", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "⌫", "="];
const shortcuts = { Enter: "=", Backspace: "⌫", Delete: "AC", "*": "×", "/": "÷", "-": "−" };

function BusinessForm({ mode, onResult, onEdit }) {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [included, setIncluded] = useState(false);
  const margin = mode === "Margin";
  return <Stack as="form" spacing="var(--calc-gap)" onChange={onEdit} onSubmit={event => {
    event.preventDefault();
    onResult(() => businessResult(mode, first, second, included));
  }}>
    <Box as="label" fontSize="sm">{margin ? "Cost price (₹)" : "Amount (₹)"}
      <Input mt={1} type="number" min="0" step="0.01" required value={first} onChange={e => setFirst(e.target.value)} />
    </Box>
    <Box as="label" fontSize="sm">{margin ? "Selling price (₹)" : mode + " (%)"}
      <Input mt={1} type="number" min="0" step="0.01" required value={second} onChange={e => setSecond(e.target.value)} />
    </Box>
    {mode === "GST" && <Checkbox colorScheme="teal" isChecked={included}
      onChange={e => setIncluded(e.target.checked)}>Amount includes GST</Checkbox>}
    <Button colorScheme="teal" type="submit">{margin ? "Calculate profit margin" :
      mode === "GST" && included ? "Calculate price before GST" : "Calculate total"}</Button>
  </Stack>;
}

export default function Calculator() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("Basic");
  const [calc, setCalc] = useState(initial);
  const [history, setHistory] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const panel = useRef(null);
  const drag = useRef(null);
  const reducedMotion = usePrefersReducedMotion();
  const toast = useToast();

  function close() {
    drag.current = null;
    setOpen(false);
  }

  useEffect(() => {
    function shortcut(event) {
      if (document.querySelector('[aria-modal="true"]:not(.retail-calculator)')) return;
      if (event.key === "Escape" && open) {
        close();
        return;
      }
      if (event.code !== "KeyC" || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey ||
          event.repeat) return;
      event.preventDefault();
      if (open) close();
      else setOpen(true);
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement;
    const root = document.getElementById("root");
    const wasInert = root?.inert;
    const node = panel.current;
    node.focus({ preventScroll: true });
    if (root) root.inert = true;
    const viewport = window.visualViewport;
    function keepVisible() {
      node.style.setProperty("--view-height", (viewport?.height ?? window.innerHeight) + "px");
      node.style.setProperty("--view-width", (viewport?.width ?? window.innerWidth) + "px");
      node.style.setProperty("--view-top", (viewport?.offsetTop ?? 0) + "px");
      node.style.setProperty("--view-left", (viewport?.offsetLeft ?? 0) + "px");
      if (node.style.left) move(node, node.offsetLeft, node.offsetTop);
    }
    keepVisible();
    const observer = new ResizeObserver(keepVisible);
    observer.observe(node);
    window.addEventListener("resize", keepVisible);
    viewport?.addEventListener("resize", keepVisible);
    viewport?.addEventListener("scroll", keepVisible);
    return () => {
      if (root) root.inert = wasInert;
      previousFocus?.focus({ preventScroll: true });
      observer.disconnect();
      window.removeEventListener("resize", keepVisible);
      viewport?.removeEventListener("resize", keepVisible);
      viewport?.removeEventListener("scroll", keepVisible);
    };
  }, [open]);

  function move(node, x, y) {
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    node.style.right = "auto";
    node.style.left = Math.max(left + 8, Math.min(x, left + (viewport?.width ?? window.innerWidth) - node.offsetWidth - 8)) + "px";
    node.style.top = Math.max(top + 8, Math.min(y, top + (viewport?.height ?? window.innerHeight) - node.offsetHeight - 8)) + "px";
  }

  function run(calculate) {
    try {
      const entry = calculate();
      setError("");
      setResult(entry);
      if (entry) setHistory(rows => [entry, ...rows].slice(0, 20));
    } catch (err) {
      setError(err.message);
      setResult(null);
      setCalc(initial);
    }
  }

  function input(key) {
    panel.current.focus({ preventScroll: true });
    run(() => {
      const next = press(calc, key);
      setCalc(next);
      if (key === "=" && calc.operator && !calc.fresh) {
        return { expression: [calc.left, calc.operator, calc.display].join(" "), value: next.display };
      }
      return null;
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(result?.value ?? calc.display);
      toast({ status: "success", title: "Result copied", duration: 1500 });
    } catch {
      toast({ status: "warning", title: "Select the result to copy it manually." });
    }
  }

  function changeMode(next) {
    setMode(next);
    setResult(null);
    setError("");
  }

  function keyDown(event) {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
      return;
    }
    if (mode !== "Basic" || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Enter" && event.target.closest("button")) return;
    const key = shortcuts[event.key] || event.key;
    if (keys.includes(key)) {
      event.preventDefault();
      input(key);
    }
  }

  const display = result ? [result.prefix, result.value, result.suffix].join("") : calc.display;
  const empty = error || (mode !== "Basic" && !result);

  return <>
    <IconButton aria-label="Calculator" aria-expanded={open} title={open ? undefined : "Calculator (Alt + Shift + C)"}
      icon={<FaCalculator />} variant="ghost" sx={notificationButton} onClick={() => setOpen(!open)} />
    {createPortal(
      <Fade in={open} unmountOnExit className="calculator-overlay"
        transition={{ enter: { duration: reducedMotion ? 0 : 0.16 }, exit: { duration: reducedMotion ? 0 : 0.12 } }}>
      <Box className="calculator-backdrop" aria-hidden="true" onClick={close} />
      <Box ref={panel} role="dialog" aria-modal={open} aria-label="Calculator" tabIndex={-1} onKeyDown={keyDown}
        className="retail-calculator" data-mode={mode} position="fixed" zIndex={1250}
        sx={layoutScale} outline="none">
        <Box className="calculator-surface" display="flex" flexDirection="column"
        bg={colors.surface} color={colors.textPrimary} borderWidth="1px" borderColor={colors.glassBorderStrong}
        shadow="2xl" rounded="2xl">
        <Flex align="center" gap={1} mb="var(--calc-gap)" flexShrink={0}>
          <Flex flex={1} align="center" gap={2} cursor="move" touchAction="none" userSelect="none"
            onPointerDown={e => {
              const node = panel.current;
              node.focus();
              drag.current = [e.clientX - node.offsetLeft, e.clientY - node.offsetTop];
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={e => {
              if (drag.current) move(panel.current, e.clientX - drag.current[0], e.clientY - drag.current[1]);
            }}
            onLostPointerCapture={() => { drag.current = null; }}>
            <FaGripVertical /><Text fontSize="15px" fontWeight="bold">Calculator</Text>
          </Flex>
          <IconButton size="sm" variant="ghost" aria-label="Calculation history" icon={<FaHistory />}
            onClick={() => changeMode(mode === "History" ? "Basic" : "History")} />
          <IconButton size="sm" variant="ghost" aria-label="Close calculator" icon={<FaTimes />} onClick={close} />
        </Flex>
        <Box overflowY="auto" overscrollBehavior="contain" minH={0} p="2px">
        {mode === "History" ? <Stack spacing="var(--calc-gap)">
          <Text fontWeight="semibold">Recent calculations</Text>
          {!history.length && <Text fontSize="sm">No calculations yet.</Text>}
          {history.map((row, index) => <Button key={index} h="auto" p="var(--calc-gap)" fontSize="inherit" whiteSpace="normal" overflowWrap="anywhere" onClick={() => {
            setCalc({ ...initial, display: row.value });
            changeMode("Basic");
            panel.current.focus();
          }}>{row.expression} = {row.prefix}{row.value}{row.suffix}</Button>)}
          <Flex justify="space-between">
            <Button size="sm" onClick={() => changeMode("Basic")}>Back</Button>
            <Button size="sm" variant="ghost" onClick={() => setHistory([])}>Clear history</Button>
          </Flex>
        </Stack> : <Grid className="calculator-body" gap="var(--calc-gap)">
          <Flex gap={1} wrap="wrap">
            {["Basic", "GST", "Discount", "Margin"].map(name => <Button key={name} flex="1 0 auto" size="xs" h="var(--calc-tab)" px={1}
              aria-pressed={mode === name} colorScheme={mode === name ? "teal" : "gray"}
              onClick={() => changeMode(name)}>{name}</Button>)}
          </Flex>
          <Box bg={colors.backgroundSecondary} p="var(--calc-gap)" rounded="xl" aria-live="polite" overflowWrap="anywhere">
            <Text fontSize="sm" color={colors.textSecondary}>{error || result?.detail || result?.expression ||
              (mode === "Basic" && calc.operator ? calc.left + " " + calc.operator : mode)}</Text>
            <Flex align="center" justify="space-between" gap={2}>
              <IconButton size="sm" variant="ghost" aria-label="Copy result" icon={<FaCopy />}
                isDisabled={!!error || (mode !== "Basic" && !result)} onClick={copy} />
              <Text as="output" minW={0} fontSize="var(--calc-output)" fontWeight="bold" textAlign="right" userSelect="text">
                {empty ? "—" : display}
              </Text>
            </Flex>
          </Box>
          {mode === "Basic" ? <Grid className="calculator-keys" templateColumns="repeat(4, minmax(0, 1fr))" gap="var(--calc-key-gap)">
            {keys.map(key => <Button key={key} minW={0} px={1} h="var(--calc-key)" fontSize="var(--calc-digit)" onClick={() => input(key)}
              colorScheme={key === "AC" ? "red" : /[0-9.]/.test(key) ? "gray" : "teal"}
              variant={key === "=" || /[0-9.]/.test(key) ? "solid" : "outline"}>{key}</Button>)}
          </Grid> : <BusinessForm key={mode} mode={mode} onResult={run} onEdit={() => changeMode(mode)} />}
        </Grid>}
        </Box>
        </Box>
      </Box>
      </Fade>, document.body
    )}
  </>;
}
