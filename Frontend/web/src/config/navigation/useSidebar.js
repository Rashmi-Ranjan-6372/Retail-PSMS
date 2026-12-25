import { createContext, useContext, useEffect, useState } from "react";
import api from "../../api/api";
import { ENDPOINTS } from "../../api/endpoints";
import useAuth from "../../hooks/useAuth";
import { getSidebarByRole } from "./index";
import { resolveMenu } from "./menu";

export const SidebarContext = createContext([]);
export const useSidebar = () => useContext(SidebarContext);

export function useSidebarMenu() {
  const { user, role } = useAuth();
  const account = JSON.stringify([user?.id ?? user?.username, role, user?.retailer, user?.branch]);
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get(ENDPOINTS.SIDEBAR, { signal, timeout: 8000 });
        const items = data.role === role ? resolveMenu(data.data, getSidebarByRole(role)) : [];
        if (!signal.aborted) setLoaded({ account, items });
      } catch (error) {
        if (signal.aborted) return;
        const denied = [401, 403].includes(error.response?.status);
        setLoaded({ account, items: denied ? [] : getSidebarByRole(role) });
      }
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [account, role]);
  return loaded?.account === account ? loaded.items : null;
}
