import { createContext, useContext, useEffect, useState } from "react";
import api from "../../api/api";
import { ENDPOINTS } from "../../api/endpoints";
import useAuth from "../../hooks/useAuth";
import { getSidebarByRole } from "./index";
import { resolveMenu } from "./menu";

export const SidebarContext = createContext({ menus: [] });
export const useSidebar = () => useContext(SidebarContext).menus;

export function useSidebarMenu() {
  const { user, role } = useAuth();
  const account = JSON.stringify([user?.id ?? user?.username, role, user?.retailer, user?.branch]);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get(ENDPOINTS.SIDEBAR, { signal, timeout: 8000 });
        const items = data.role === role ? resolveMenu(data.data, getSidebarByRole(role)) : [];
        if (!signal.aborted) setLoaded({ account, items });
      } catch {
        // Local routes may include pages hidden by the administrator.
        if (!signal.aborted) setLoaded({ account, items: [], failed: true });
      }
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [account, role, attempt]);
  const current = loaded?.account === account ? loaded : null;
  return {
    menus: current?.items ?? null,
    failed: current?.failed,
    retry() {
      setLoaded(null);
      setAttempt(value => value + 1);
    },
  };
}
