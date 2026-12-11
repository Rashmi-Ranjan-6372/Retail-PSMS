import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, Button, useToast } from "@chakra-ui/react";

import { forgotPassword } from "../../api/authAPI";

import Background from "../../components/common/Background";

import { PrimaryButton } from "../../components/common/buttons";
import { TextInput } from "../../components/common/inputs";
import { Heading, Text } from "../../components/common/typography";

import { pageContainer } from "../../styles/common/layout";
import { glassCard } from "../../styles/components/cards";
import { form, formGroup } from "../../styles/components/forms";
import { errorAlert } from "../../styles/components/alerts";
import { ghostButton } from "../../styles/components/buttons";

const ForgotPassword = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");

    if (!email.trim()) {
      setError("Please enter your registered email.");
      return;
    }

    try {
      setLoading(true);

      const { data } = await forgotPassword({
        email: email.trim(),
      });

      if (data.success) {
        toast({
          status: "success",
          title: "Password reset requested",
          description: "If the email is registered, a reset link will be sent.",
        });
      } else {
        setError(data.message || "Something went wrong.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to send password reset email.",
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
          Forgot Password
        </Heading>

        <Text
          variant="muted"
          sx={{
            textAlign: "center",
            mb: "28px",
          }}
        >
          Enter your registered email address to receive a password reset link.
        </Text>

        {error && (
          <Box sx={errorAlert} role="alert">
            {error}
          </Box>
        )}

        <Box as="form" sx={form} onSubmit={handleSubmit}>
          <Box sx={formGroup}>
            <TextInput
              label="Registered Email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </Box>

          <PrimaryButton
            type="submit"
            isLoading={loading}
            loadingText="Sending..."
          >
            Send Reset Link
          </PrimaryButton>

          <Button
            type="button"
            sx={ghostButton}
            onClick={() => navigate("/login")}
            isDisabled={loading}
          >
            Back to Login
          </Button>
        </Box>
      </Box>
    </Box>
  );
};

export default ForgotPassword;
