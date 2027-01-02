import { createContext, useState } from "react";
import useAuth from "../../../hooks/useAuth";

export function useAccountKey() {
  return accountKey(useAuth().user);
}

export function accountKey(user) {
  return JSON.stringify([user?.id ?? user?.username ?? user?.email, user?.role, user?.retailer, user?.branch]);
}

export function usePreference(name, fallback, session = false) {
  const key = "workspace:" + useAccountKey() + ":" + name;
  const [change, setChange] = useState(null);
  const [failed, setFailed] = useState(false);
  let value = fallback;
  try {
    if (change?.key === key) value = change.next ?? fallback;
    else {
      const storage = session ? sessionStorage : localStorage;
      value = JSON.parse(storage.getItem(key)) ?? fallback;
    }
  } catch { /* Storage may be disabled. */ }

  function save(next) {
    try {
      const storage = session ? sessionStorage : localStorage;
      if (next === null) storage.removeItem(key);
      else storage.setItem(key, JSON.stringify(next));
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setChange({ key, next });
  }
  return [value, save, failed];
}
export const WorkspaceContext = createContext(null);
