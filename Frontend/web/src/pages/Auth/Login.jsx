import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Link } from "@chakra-ui/react";

import { loginUser } from "../../api/authAPI";
import useAuth from "../../hooks/useAuth";
import SMTPRecovery from "./SMTPRecovery";
import Background from "../../components/common/Background";

import { PrimaryButton } from "../../components/common/buttons";
import { TextInput, PasswordInput } from "../../components/common/inputs";
import { Heading, Text } from "../../components/common/typography";

import { pageContainer } from "../../styles/common/layout";
import { loginCard } from "../../styles/components/cards";
import { form } from "../../styles/components/forms";
import { errorAlert } from "../../styles/components/alerts";
import { link } from "../../styles/common/typography";

const Login = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [formData, setFormData] = useState({
    username: "",
    password: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [recovery, setRecovery] = useState(null);

  useEffect(() => {
    if (recovery !== "available") return;
    const timer = setTimeout(() => setRecovery(null), 300000);
    return () => clearTimeout(timer);
  }, [recovery]);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setRecovery(null);
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setRecovery(null);
    setError("");

    if (!formData.username.trim() || !formData.password) {
      setError("Please enter username and password.");
      return;
    }

    try {
      setLoading(true);

      const { data } = await loginUser({
        username: formData.username.trim(),
        password: formData.password,
      });

      if (data.otp_required) {
        navigate("/verify-otp", {
          state: {
            user_id: data.user_id,
            username: formData.username,
          },
        });
        return;
      }

      if (data.success) {
        login(data);
        navigate("/dashboard");
        return;
      }

      setError(data.message || "Invalid username or password.");
    } catch (err) {
      const data = err.response?.data;
      if (
        err.response?.status === 503 &&
        data?.smtp_recovery_available === true
      ) {
        setRecovery("available");
      }
      const errors = data?.errors;
      setError(
        data?.message ||
          data?.detail ||
          errors?.non_field_errors?.[0] ||
          errors?.username?.[0] ||
          errors?.password?.[0] ||
          "Login failed. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  if (recovery === "open") {
    return (
      <SMTPRecovery
        onClose={() => {
          setRecovery(null);
          setError("");
          setFormData({ username: "", password: "" });
        }}
      />
    );
  }

  return (
    <Box sx={{ ...pageContainer, minH: "100dvh", py: "clamp(12px, 3dvh, 20px)" }}>
      <Background />

      <Box sx={loginCard}>
        <Heading variant="page" sx={{ textAlign: "center", mb: "5px" }}>
          🔐 Welcome Back
        </Heading>

        <Text variant="muted" sx={{ textAlign: "center", mb: "var(--login-spacing, 28px)" }}>
          Login to continue
        </Text>

        {error && (
          <Box sx={errorAlert} role="alert">
            {error}
          </Box>
        )}

        <Box
          as="form"
          sx={form}
          onSubmit={handleSubmit}
          mt="var(--login-spacing, 24px)"
          display="flex"
          flexDirection="column"
          gap="var(--login-gap, 20px)"
        >
          <TextInput
            label="Username"
            name="username"
            value={formData.username}
            onChange={handleChange}
            isDisabled={loading}
            autoComplete="username"
            isRequired
          />

          <PasswordInput
            label="Password"
            name="password"
            value={formData.password}
            onChange={handleChange}
            isDisabled={loading}
            autoComplete="current-password"
            isRequired
          />

          <Box display="flex" justifyContent="flex-end" mb="var(--login-link-gap, 16px)">
            <Link as="button" type="button" sx={link} onClick={() => navigate("/forgot-password")}>
              Forgot Password?
            </Link>
          </Box>

          <PrimaryButton
            type="submit"
            isLoading={loading}
            loadingText="Logging in..."
          >
            Login
          </PrimaryButton>
          {recovery === "available" && (
            <Link
              as="button"
              type="button"
              sx={link}
              onClick={() => setRecovery("open")}
            >
              Platform owner email recovery
            </Link>
          )}
        </Box>
      </Box>
    </Box>
  );
};

export default Login;
