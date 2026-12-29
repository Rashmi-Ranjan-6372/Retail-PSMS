
import axios from "axios";
import { reportFailure } from "./availability.js";
import { completeCollection } from "./collection.js";
import { API_BASE_URL, ENDPOINTS } from "./endpoints.js";

const api = axios.create({
  baseURL: API_BASE_URL,
});

// Requests that must not carry an old access token.
const isPublicAuthRequest = (url = "") => {
  const publicEndpoints = [
    ENDPOINTS.LOGIN,
    ENDPOINTS.SMTP_RECOVERY_VERIFY,
    ENDPOINTS.SMTP_RECOVERY_SETUP,
    ENDPOINTS.VERIFY_OTP,
    ENDPOINTS.RESEND_OTP,
    ENDPOINTS.FORGOT_PASSWORD,
    ENDPOINTS.VERIFY_PASSWORD_OTP,
    ENDPOINTS.SET_PASSWORD,
    ENDPOINTS.REFRESH_TOKEN,
  ];

  return publicEndpoints.some((endpoint) => url.includes(endpoint));
};

// Expiry is a scheduling hint only. The server still validates each token.
function expiresSoon(token) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(payload));
    return Number.isFinite(exp) && exp * 1000 <= Date.now() + 30000;
  } catch {
    return false;
  }
}

function endSession() {
  for (const key of ["accessToken", "refreshToken", "user"]) {
    localStorage.removeItem(key);
  }
  if (window.location.pathname !== "/login") window.location.replace("/login");
}

const pending = new Map();
let lastRotation;

function refreshAccess(refresh) {
  if (pending.has(refresh)) return pending.get(refresh);

  const previous = localStorage.getItem("accessToken");
  const request = axios
    .post(API_BASE_URL + ENDPOINTS.REFRESH_TOKEN.slice(1),
      { refresh }, { timeout: 15000 })
    .then(({ data }) => {
      if (localStorage.getItem("refreshToken") !== refresh) {
        throw new Error("Session changed during refresh");
      }
      if (!data.access) throw new Error("Missing access token");
      if (data.refresh) localStorage.setItem("refreshToken", data.refresh);
      localStorage.setItem("accessToken", data.access);
      lastRotation = { previous, current: data.access };
      return data.access;
    })
    .catch((error) => {
      if ([400, 401, 403].includes(error.response?.status) &&
        localStorage.getItem("refreshToken") === refresh) {
        endSession();
      }
      throw error;
    })
    .finally(() => pending.delete(refresh));

  pending.set(refresh, request);
  return request;
}

api.interceptors.request.use(async (config) => {
  delete config.headers.Authorization;
  if (isPublicAuthRequest(config.url)) return config;

  let token = localStorage.getItem("accessToken");
  const refresh = localStorage.getItem("refreshToken");
  if (config._retry && config._retry !== token) {
    throw new Error("Session changed before retry");
  }
  if (!config._retry && refresh && (pending.has(refresh) || expiresSoon(token))) {
    token = await refreshAccess(refresh);
  }
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (config.url === ENDPOINTS.LOGOUT) {
    config.data = { refresh: localStorage.getItem("refreshToken") };
  }
  return config;
});

api.interceptors.response.use(
  (response) => completeCollection(api, response),
  async (error) => {
    reportFailure(error);
    const config = error.config;
    if (!config || error.response?.status !== 401 || isPublicAuthRequest(config.url)) {
      throw error;
    }

    const current = localStorage.getItem("accessToken");
    const sent = config.headers.Authorization?.slice(7);
    if (sent !== current) {
      // A late 401 can arrive after another request has rotated the tokens.
      if (config._retry || !current || lastRotation?.previous !== sent ||
        lastRotation?.current !== current) throw error;
      config._retry = current;
    } else {
      const refresh = localStorage.getItem("refreshToken");
      if (!refresh || config._retry) {
        endSession();
        throw error;
      }
      config._retry = await refreshAccess(refresh);
    }
    return api(config);
  }
);

export default api;
