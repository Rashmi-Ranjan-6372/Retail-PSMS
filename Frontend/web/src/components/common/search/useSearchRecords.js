import { useEffect, useRef, useState } from "react";
import { loadLists, searchRecords } from "./search";

export default function useSearchRecords(open, role, term) {
  const lists = useRef(null);
  const [result, setResult] = useState(null);
  const enabled = open && role === "platform_owner" && term.length >= 2;

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const session = { signal: controller.signal };
    lists.current = session;
    return () => {
      controller.abort();
      lists.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      const session = lists.current;
      session.data ??= loadLists(session.signal);
      const data = await searchRecords(term, signal, session.data);
      if (!signal.aborted) setResult({ ...data, term });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, term]);

  const reset = () => setResult(null);
  if (!enabled) return { reset };
  return result?.term === term ? { ...result, reset } : { loading: true, reset };
}
