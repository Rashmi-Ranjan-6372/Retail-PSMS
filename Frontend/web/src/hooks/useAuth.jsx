import api from "../api/api";
import { ENDPOINTS } from "../api/endpoints";

const useAuth = () => {
  const token = localStorage.getItem("accessToken");
  const refreshToken = localStorage.getItem("refreshToken");

  const user = JSON.parse(localStorage.getItem("user") || "null");

  const login = (data) => {
    localStorage.setItem("accessToken", data.tokens.access);
    localStorage.setItem("refreshToken", data.tokens.refresh);
    localStorage.setItem("user", JSON.stringify(data.user));
  };

  const logout = async () => {
    let confirmed = false;
    try {
      if (localStorage.getItem("refreshToken")) {
        const { data } = await api.post(ENDPOINTS.LOGOUT, null, { timeout: 8000 });
        confirmed = data.success === true;
      }
    } catch {
      // Always clear this browser even if the server is unreachable.
    } finally {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("user");
      delete api.defaults.headers.common.Authorization;
    }
    return confirmed;
  };

  const hasRole = (...roles) => {
    return roles.includes(user?.role);
  };

  const hasPermission = (permission) => {
    return user?.permissions?.includes(permission);
  };

  return {
    user,
    token,
    refreshToken,
    role: user?.role,
    isAuthenticated: Boolean(token),
    login,
    logout,
    hasRole,
    hasPermission,
  };
};

export default useAuth;
