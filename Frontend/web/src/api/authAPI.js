import api from "./api";
import { ENDPOINTS } from "./endpoints";

export const loginUser = (data) => {
  return api.post(ENDPOINTS.LOGIN, data);
};

export const verifyOTP = (data) => {
  return api.post(ENDPOINTS.VERIFY_OTP, data);
};

export const resendOTP = (data) => {
  return api.post(ENDPOINTS.RESEND_OTP, data);
};

export const forgotPassword = (data) => {
  return api.post(ENDPOINTS.FORGOT_PASSWORD, data);
};

export async function resetPassword({ token, otp, password, confirm_password }) {
  if (otp !== undefined) {
    const verification = await api.post(ENDPOINTS.VERIFY_PASSWORD_OTP, { token, otp });
    if (!verification.data.success) return verification;
  }
  return api.post(ENDPOINTS.SET_PASSWORD, { token, password, confirm_password });
}
