import { useCallback, useEffect, useRef, useState } from "react";

import { notificationPath } from "./notificationPath";
import useAuth from "../../../hooks/useAuth";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";

export default function useNotifications() {
  const { user, role } = useAuth();
  const getPath = item => notificationPath(item, role);
  const storageKey = "psms.notificationPreferences." + (user?.id ?? user?.username);
  const [storageError, setStorageError] = useState(false);
  const [preferences, setPreferences] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      return { badge: saved?.badge !== false, limit: [3, 5, 10].includes(saved?.limit) ? saved.limit : 5 };
    } catch {
      return { badge: true, limit: 5 };
    }
  });
  const updatePreferences = changes => {
    const next = { ...preferences, ...changes };
    setPreferences(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  };

  const [summary, setSummary] = useState({});
  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const { data } = await api.get(ENDPOINTS.NOTIFICATION_UNREAD_COUNT);
      if (request === latest.current) setSummary(data.data);
    } catch {
      // Retry on the next visible poll.
    }
  }, []);

  useEffect(() => {
    const poll = () => {
      if (!document.hidden) refresh();
    };
    const timer = window.setInterval(poll, 5000);
    const initial = window.setTimeout(poll, 0);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refresh]);

  return {
    preferences, updatePreferences, storageError, getPath, summary, refresh,
    unreadCount: summary.quiet ? 0 : summary.unread_count || 0,
  };
}
