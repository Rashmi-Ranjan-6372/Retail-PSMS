import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { Box, Button, Checkbox, Flex, Grid, IconButton, Input, Stack, Text, useToast } from "@chakra-ui/react";
import { FaCalculator, FaHistory, FaTimes, FaCopy, FaGripVertical } from "react-icons/fa";
import { colors } from "../../../styles/common/colors";
import { notificationButton } from "../../../styles/components/buttons";
import { businessResult, initial, press } from "./calculatorUtils";

const keys = ["AC", "±", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "⌫", "="];
const shortcuts = { Enter: "=", Backspace: "⌫", Delete: "AC", "*": "×", "/": "÷", "-": "−" };

function BusinessForm({ mode, onResult, onEdit }) {
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [included, setIncluded] = useState(false);
  const margin = mode === "Margin";
  return <Stack as="form" spacing={3} onChange={onEdit} onSubmit={event => {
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
  const previousFocus = useRef(null);
  const toast = useToast();

  function close() {
    setOpen(false);
    previousFocus.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    function shortcut(event) {
      if (event.key === "Escape" && open && !document.querySelector('[aria-modal="true"]')) {
        close();
        return;
      }
      if (event.code !== "KeyC" || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey ||
          event.repeat || document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      if (open) close();
      else setOpen(true);
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    previousFocus.current = document.activeElement;
    const node = panel.current;
    node.focus({ preventScroll: true });
    function keepVisible() {
      if (node.style.left) move(node, node.offsetLeft, node.offsetTop);
    }
    const observer = new ResizeObserver(keepVisible);
    observer.observe(node);
    window.addEventListener("resize", keepVisible);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", keepVisible);
    };
  }, [open]);

  function move(node, x, y) {
    node.style.right = "auto";
    node.style.left = Math.max(8, Math.min(x, window.innerWidth - node.offsetWidth - 8)) + "px";
    node.style.top = Math.max(8, Math.min(y, window.innerHeight - node.offsetHeight - 8)) + "px";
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
    <IconButton aria-label="Calculator" aria-expanded={open} title="Calculator (Alt + Shift + C)"
      icon={<FaCalculator />} variant="ghost" sx={notificationButton} onClick={() => setOpen(!open)} />
    {open && createPortal(
      <Box ref={panel} role="dialog" aria-label="Calculator" tabIndex={-1} onKeyDown={keyDown}
        position="fixed" top="min(76px, 10dvh)" right={{ base: 2, md: 5 }} zIndex={1250}
        w="min(344px, calc(100vw - 16px))" maxH="calc(90dvh - 10px)" overflowY="auto"
        bg={colors.surface} color={colors.textPrimary} borderWidth="1px" borderColor={colors.glassBorderStrong}
        shadow="2xl" rounded="2xl" p={4} outline="none">
        <Flex align="center" gap={1} mb={3}>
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
            <FaGripVertical /><Text fontWeight="bold">Calculator</Text>
          </Flex>
          <IconButton size="sm" variant="ghost" aria-label="Calculation history" icon={<FaHistory />}
            onClick={() => changeMode(mode === "History" ? "Basic" : "History")} />
          <IconButton size="sm" variant="ghost" aria-label="Close calculator" icon={<FaTimes />} onClick={close} />
        </Flex>
        {mode === "History" ? <Stack>
          <Text fontWeight="semibold">Recent calculations</Text>
          {!history.length && <Text fontSize="sm">No calculations yet.</Text>}
          {history.map((row, index) => <Button key={index} h="auto" p={3} whiteSpace="normal" onClick={() => {
            setCalc({ ...initial, display: row.value });
            changeMode("Basic");
            panel.current.focus();
          }}>{row.expression} = {row.prefix}{row.value}{row.suffix}</Button>)}
          <Flex justify="space-between">
            <Button size="sm" onClick={() => changeMode("Basic")}>Back</Button>
            <Button size="sm" variant="ghost" onClick={() => setHistory([])}>Clear history</Button>
          </Flex>
        </Stack> : <Stack spacing={3}>
          <Flex gap={1}>
            {["Basic", "GST", "Discount", "Margin"].map(name => <Button key={name} flex={1} size="xs" px={1}
              aria-pressed={mode === name} colorScheme={mode === name ? "teal" : "gray"}
              onClick={() => changeMode(name)}>{name}</Button>)}
          </Flex>
          <Box bg={colors.backgroundSecondary} p={3} rounded="xl" aria-live="polite" overflowWrap="anywhere">
            <Text fontSize="sm" color={colors.textSecondary}>{error || result?.detail || result?.expression ||
              (mode === "Basic" && calc.operator ? calc.left + " " + calc.operator : mode)}</Text>
            <Flex align="center" justify="space-between" gap={2}>
              <IconButton size="sm" variant="ghost" aria-label="Copy result" icon={<FaCopy />}
                isDisabled={!!error || (mode !== "Basic" && !result)} onClick={copy} />
              <Text as="output" fontSize="2xl" fontWeight="bold" textAlign="right" userSelect="text">
                {empty ? "—" : display}
              </Text>
            </Flex>
          </Box>
          {mode === "Basic" ? <Grid templateColumns="repeat(4, 1fr)" gap={2}>
            {keys.map(key => <Button key={key} h="42px" fontSize="lg" onClick={() => input(key)}
              colorScheme={key === "AC" ? "red" : /[0-9.]/.test(key) ? "gray" : "teal"}
              variant={key === "=" || /[0-9.]/.test(key) ? "solid" : "outline"}>{key}</Button>)}
          </Grid> : <BusinessForm key={mode} mode={mode} onResult={run} onEdit={() => changeMode(mode)} />}
        </Stack>}
      </Box>, document.body
    )}
  </>;
}
