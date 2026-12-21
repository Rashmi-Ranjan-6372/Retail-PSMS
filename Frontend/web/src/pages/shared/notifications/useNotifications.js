import { useCallback, useEffect, useState } from "react";

import useAuth from "../../../hooks/useAuth";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";

export default function useNotifications() {
  const { user } = useAuth();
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

  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");

  const refreshCount = useCallback(async (signal) => {
    const response = await api.get(ENDPOINTS.NOTIFICATION_UNREAD_COUNT, { signal });
    setUnreadCount(response.data.data.unread_count);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    let pending = false;
    const poll = async () => {
      if (pending || document.hidden || controller.signal.aborted) return;
      pending = true;
      try {
        await refreshCount(controller.signal);
      } catch {
        // Retry transient failures on the next visible poll.
      } finally {
        pending = false;
        if (!document.hidden && !controller.signal.aborted) {
          timer = window.setTimeout(poll, 30_000);
        }
      }
    };
    const schedule = () => {
      window.clearTimeout(timer);
      if (!document.hidden && !pending) timer = window.setTimeout(poll, 0);
    };
    document.addEventListener("visibilitychange", schedule);
    schedule();
    return () => {
      document.removeEventListener("visibilitychange", schedule);
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [refreshCount]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [response] = await Promise.all([
        api.get(ENDPOINTS.NOTIFICATIONS),
        refreshCount(),
      ]);
      setItems(response.data.data);
    } catch {
      setError("Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [refreshCount]);

  const markRead = async (id) => {
    setUpdating(true);
    setError("");
    try {
      await api.patch(
        id == null ? ENDPOINTS.MARK_ALL_NOTIFICATIONS_READ : ENDPOINTS.MARK_NOTIFICATION_READ(id),
      );
      await load();
    } catch {
      setError("Could not mark notifications as read.");
    } finally {
      setUpdating(false);
    }
  };

  return { preferences, updatePreferences, storageError, unreadCount, items, loading, updating, error, load, markRead };
}
