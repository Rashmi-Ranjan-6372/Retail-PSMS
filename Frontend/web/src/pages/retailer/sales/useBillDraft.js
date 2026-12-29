import { useEffect, useState } from "react";
import { clearDraft } from "./billDraft";

export default function useBillDraft(key, form, lines, query, saving) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!key || saving) return;
    try {
      if (lines.length) {
        // Never restore collected cash or old outstanding amounts.
        const { branch, customer, search, customer_name, discount, payment_method } = form;
        const draft = { form: { branch, customer, search, customer_name, discount, payment_method }, lines, query };
        sessionStorage.setItem(key, JSON.stringify(draft));
      } else {
        clearDraft(key);
      }
    } catch {
      queueMicrotask(() => setFailed(true));
    }
  }, [key, form, lines, query, saving]);
  return failed;
}
