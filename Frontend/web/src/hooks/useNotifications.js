import { useCallback, useEffect, useState } from "react";

import api from "../api/api";
import { ENDPOINTS } from "../api/endpoints";

export default function useNotifications() {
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
    const poll = () => refreshCount(controller.signal).catch(() => {});
    poll();
    const timer = window.setInterval(poll, 30_000);
    return () => {
      window.clearInterval(timer);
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

  return { unreadCount, items, loading, updating, error, load, markRead };
}
