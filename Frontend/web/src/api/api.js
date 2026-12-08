
import axios from "axios";
import { ENDPOINTS } from "./endpoints";

const API_BASE_URL = "http://127.0.0.1:8002/";

const api = axios.create({
  baseURL: API_BASE_URL,
});

// Requests that must not carry an old access token.
const isPublicAuthRequest = (url = "") => {
  const publicEndpoints = [
    ENDPOINTS.LOGIN,
    ENDPOINTS.VERIFY_OTP,
    ENDPOINTS.RESEND_OTP,
    ENDPOINTS.FORGOT_PASSWORD,
    ENDPOINTS.RESET_PASSWORD,
    ENDPOINTS.REFRESH_TOKEN,
  ];

  return (
    publicEndpoints.some((endpoint) => url.includes(endpoint)) ||
    url.includes("/auth/reset-password/validate/")
  );
};

// REQUEST INTERCEPTOR
// REQUEST INTERCEPTOR
api.interceptors.request.use(
  (config) => {
    config.headers = config.headers || {};

    if (isPublicAuthRequest(config.url)) {
      delete config.headers.Authorization;
      return config;
    }

    const token = localStorage.getItem("accessToken");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      delete config.headers.Authorization;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

let refreshPromise = null;

// RESPONSE INTERCEPTOR
api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    if (!originalRequest || error.response?.status !== 401) {
      return Promise.reject(error);
    }

    if (
      isPublicAuthRequest(originalRequest.url) ||
      originalRequest._retry
    ) {
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem("refreshToken");

    if (!refreshToken) {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      window.location.href = "/login";
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      if (!refreshPromise) {
        refreshPromise = axios
          .post(
            `${API_BASE_URL}${ENDPOINTS.REFRESH_TOKEN.replace(/^\//, "")}`,
            { refresh: refreshToken }
          )
          .then((response) => {
            const newAccess = response.data.access;
            const newRefresh = response.data.refresh;

            if (!newAccess) {
              throw new Error("Access token missing from refresh response");
            }

            localStorage.setItem("accessToken", newAccess);

            if (newRefresh) {
              localStorage.setItem("refreshToken", newRefresh);
            }

            api.defaults.headers.common.Authorization =
              `Bearer ${newAccess}`;

            return newAccess;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const newAccessToken = await refreshPromise;

      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`;

      return api(originalRequest);
    } catch (refreshError) {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      window.location.href = "/login";

      return Promise.reject(refreshError);
    }
  }
);

export default api;
