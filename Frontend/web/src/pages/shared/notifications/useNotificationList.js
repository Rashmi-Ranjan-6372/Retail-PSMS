import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../../../api/api";
import { ENDPOINTS as E } from "../../../api/endpoints";

export default function useNotificationList({ summary, refresh }, limit) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const snoozed = !limit && pathname === "/notifications/snoozed";
  const [criteria, setFilters] = useState({});
  const filters = useMemo(() => snoozed ? { ...criteria, folder: "snoozed" } : criteria,
    [criteria, snoozed]);
  const [pages, setPages] = useState(1);
  const [result, setResult] = useState({ items: [], types: {} });
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [undo, setUndo] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const items = [];
        let data;
        for (let page = 1; page <= pages; page++) {
          const params = { ...filters, page, page_size: limit || 20 };
          ({ data } = await api.get(E.NOTIFICATIONS, { params, signal }));
          items.push(...data.data);
          if (page >= data.pages) break;
        }
        if (!signal.aborted) {
          setResult({ items, types: data.notification_types, more: pages < data.pages });
        }
      } catch {
        if (!signal.aborted) setError("Could not load notifications. Check your filters.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    const timer = setTimeout(load, filters.search ? 300 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters, pages, limit, summary.latest, summary.total, revision]);

  function filter(key, value) {
    if (!limit && (key === "folder" || !key)) {
      if (value === "snoozed") navigate("/notifications/snoozed");
      else if (snoozed) navigate("/notifications");
    }
    const next = key ? { ...criteria, [key]: value } : {};
    if (next.folder === "snoozed") delete next.folder;
    if (!value) delete next[key];
    setFilters(next);
    setPages(1);
    setLoading(true);
    setResult(previous => ({ ...previous, items: [], more: false }));
    setError("");
  }

  async function act(action, item = {}, value) {
    const ids = item.ids || [item.id];
    setUpdating(true);
    setError("");
    try {
      if (action === "delete") {
        if (item.ids) await api.post(E.BULK_DELETE_NOTIFICATIONS, { ids });
        else await api.delete(E.DELETE_NOTIFICATION(item.id));
        setUndo(ids);
      } else if (action === "read") {
        await api.patch(item.id ? E.MARK_NOTIFICATION_READ(item.id) : E.MARK_ALL_NOTIFICATIONS_READ);
      } else if (action === "approve" || action === "reject") {
        if (item.pause) {
          await api.post(E.SUBSCRIPTION_PAUSES, {
            action, pause: item.pause, subscription: item.subscription, reason: value || undefined,
          });
        } else if (action === "approve") {
          await api.post(E.APPROVE_EXPENSE(item.expense));
        } else {
          await api.post(E.CANCEL_EXPENSE(item.expense), { cancellation_reason: value });
        }
      } else {
        await api.patch(E.NOTIFICATION_CHANGE, { ids, action, until: value });
        if (action === "undo") setUndo(previous => previous.filter(id => !ids.includes(id)));
      }
      setRevision(n => n + 1);
      refresh();
      return true;
    } catch (err) {
      setError(err.response?.data?.detail || "Could not update notification. Check the request and try again.");
      return false;
    } finally {
      setUpdating(false);
    }
  }

  function loadMore() {
    setLoading(true);
    setPages(n => n + 1);
  }

  return { ...result, filters, filter, act, loading, updating, error, undo, loadMore };
}
