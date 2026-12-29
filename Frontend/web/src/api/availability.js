import axios from "axios";
import { API_BASE_URL } from "./endpoints.js";

const listeners = new Set();
let status = null;
let pending;
let revision = 0;

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getStatus = () => status;

function publish(next) {
  revision++;
  if (next !== status) {
    status = next;
    listeners.forEach(listener => listener());
  }
  return status;
}

function failure(response) {
  if (response?.status === 503 && response.data?.code === "maintenance") return "maintenance";
  return globalThis.navigator?.onLine === false ? "offline" : "server-down";
}

// Bypass auth and the API interceptors. Concurrent failures share a single probe.
export function checkAvailability() {
  if (pending) return pending;
  const atStart = revision;
  pending = axios.get(API_BASE_URL + "health/", { timeout: 5000 })
    .then(response => {
      if (revision !== atStart) return status;
      return publish(response.data?.status === "ok" ? null : "server-down");
    })
    .catch(error => revision === atStart ? publish(failure(error.response)) : status)
    .finally(() => { pending = null; });
  return pending;
}

export function reportFailure(error) {
  if (axios.isCancel(error)) return;
  if (error.response?.status === 503 && error.response.data?.code === "maintenance") {
    publish("maintenance");
  } else if (!status && (error.response?.status >= 500 ||
    ["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT"].includes(error.code))) {
    void checkAvailability();
  }
}
