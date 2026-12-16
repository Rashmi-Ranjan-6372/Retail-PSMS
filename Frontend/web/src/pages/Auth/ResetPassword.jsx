import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Box, useToast } from "@chakra-ui/react";

import { resetPassword } from "../../api/authAPI";

import Background from "../../components/common/Background";

import { PasswordInput, TextInput } from "../../components/common/inputs";
import {
  PrimaryButton,
  SecondaryButton,
} from "../../components/common/buttons";
import { Heading, Text } from "../../components/common/typography";

import { pageContainer } from "../../styles/common/layout";
import { glassCard } from "../../styles/components/cards";
import { form } from "../../styles/components/forms";
import { errorAlert } from "../../styles/components/alerts";

const ResetPassword = ({ initialSetup = false }) => {
  const title = initialSetup ? "Set Password" : "Reset Password";
  const navigate = useNavigate();
  const toast = useToast();
  const { token } = useParams();

  const [formData, setFormData] = useState({
    otp: "",
    password: "",
    confirm_password: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");

    if (!initialSetup && !/^\d{6}$/.test(formData.otp.trim())) {
      setError("Enter the six-digit code from your email.");
      return;
    }

    if (!formData.password.trim() || !formData.confirm_password.trim()) {
      setError("Please fill all fields.");
      return;
    }

    if (formData.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (formData.password !== formData.confirm_password) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);

      const { data } = await resetPassword({
        token,
        otp: initialSetup ? undefined : formData.otp.trim(),
        confirm_password: formData.confirm_password,
        password: formData.password,
      });

      if (data.success) {
        toast({ status: "success", title: initialSetup ? "Password set" : "Password reset", description: "Sign in with your new password." });
        navigate("/login", { replace: true });
        return;
      }

      setError(data.message || "Unable to reset password.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Password reset failed.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={pageContainer}>
      <Background />

      <Box sx={glassCard}>
        <Heading
          variant="page"
          sx={{
            textAlign: "center",
            mb: "5px",
          }}
        >
          🔒 {title}
        </Heading>

        <Text
          variant="muted"
          sx={{
            textAlign: "center",
            mb: "28px",
          }}
        >
          {initialSetup
            ? "Choose a password with at least 8 characters. You’ll receive a verification code when you sign in."
            : "Enter the code from your email and choose a new password."}
        </Text>

        {error && (
          <Box sx={errorAlert} role="alert">
            {error}
          </Box>
        )}

        <Box as="form" sx={form} onSubmit={handleSubmit}>
          {!initialSetup && (
            <TextInput label="Email code" name="otp" inputMode="numeric" autoComplete="one-time-code"
              maxLength={6} value={formData.otp} onChange={handleChange} />
          )}
          <PasswordInput
            label="New Password"
            name="password"
            value={formData.password}
            onChange={handleChange}
            autoComplete="new-password"
          />

          <PasswordInput
            label="Confirm Password"
            name="confirm_password"
            value={formData.confirm_password}
            onChange={handleChange}
            autoComplete="new-password"
          />

          <PrimaryButton
            type="submit"
            isLoading={loading}
            loadingText="Saving password..."
          >
            {title}
          </PrimaryButton>
          {initialSetup && (
            <SecondaryButton type="button" onClick={() => navigate("/forgot-password")} isDisabled={loading}>
              Link expired? Request a new link
            </SecondaryButton>
          )}

          <SecondaryButton
            type="button"
            onClick={() => navigate("/login")}
            isDisabled={loading}
          >
            Back to Login
          </SecondaryButton>
        </Box>
      </Box>
    </Box>
  );
};

export default ResetPassword;
