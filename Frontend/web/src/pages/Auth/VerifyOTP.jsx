import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Box, HStack, Input } from "@chakra-ui/react";

import { verifyOTP, resendOTP } from "../../api/authAPI";
import useAuth from "../../hooks/useAuth";

import Background from "../../components/common/Background";

import {
  PrimaryButton,
  SecondaryButton,
} from "../../components/common/buttons";

import { Heading, Text } from "../../components/common/typography";

import { pageContainer } from "../../styles/common/layout";
import { glassCard } from "../../styles/components/cards";
import { form } from "../../styles/components/forms";
import { pinContainer, pinInput } from "../../styles/components/inputs";
import { errorAlert, successAlert } from "../../styles/components/alerts";

const OTP_TIMER_DURATION = 60;

const VerifyOTP = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const user_id = location.state?.user_id;
  const username = location.state?.username;

  const [otp, setOtp] = useState(["", "", "", "", "", ""]);

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [timeLeft, setTimeLeft] = useState(OTP_TIMER_DURATION);

  const inputRefs = useRef([]);

  useEffect(() => {
    if (!user_id) {
      navigate("/login", { replace: true });
      return;
    }

    inputRefs.current[0]?.focus();
  }, [user_id, navigate]);

  useEffect(() => {
    if (timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((previousTime) => (previousTime > 0 ? previousTime - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft]);

  // Format timer as MM:SS
  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds,
    ).padStart(2, "0")}`;
  };

  const handleChange = (value, index) => {
    if (!/^\d?$/.test(value)) return;

    const updated = [...otp];
    updated[index] = value;

    setOtp(updated);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === "Backspace" && otp[index] === "" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();

    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);

    if (!pasted) return;

    const values = pasted.split("");
    const updated = [...otp];

    values.forEach((digit, index) => {
      updated[index] = digit;
    });

    setOtp(updated);

    inputRefs.current[Math.min(values.length, 5)]?.focus();
  };

  const handleVerify = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    const otpValue = otp.join("");

    if (otpValue.length !== 6) {
      setError("Please enter the complete 6-digit OTP.");
      return;
    }

    try {
      setLoading(true);

      const { data } = await verifyOTP({
        user_id,
        otp: otpValue,
      });

      if (data.success) {
        login({
          user: data.user,
          tokens: {
            access: data.access,
            refresh: data.refresh,
          },
        });

        navigate("/dashboard", {
          replace: true,
        });

        return;
      }

      setError(data.message || "Invalid OTP.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "OTP verification failed.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (timeLeft > 0 || resending) return;

    try {
      setResending(true);

      setError("");
      setMessage("");

      const { data } = await resendOTP({
        user_id,
      });

      if (data.success) {
        setMessage("A new OTP has been sent to your registered email.");

        setOtp(["", "", "", "", "", ""]);

        setTimeLeft(OTP_TIMER_DURATION);

        inputRefs.current[0]?.focus();
      } else {
        setError(data.message || "Unable to resend OTP.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.detail ||
          "Unable to resend OTP.",
      );
    } finally {
      setResending(false);
    }
  };

  const canResend = timeLeft === 0 && !resending && !loading;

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
          Email Verification
        </Heading>

        <Text
          variant="muted"
          sx={{
            textAlign: "center",
            mb: "28px",
          }}
        >
          Enter the 6-digit OTP sent to your registered email.
        </Text>

        {username && (
          <Text
            variant="body"
            sx={{
              textAlign: "center",
              mb: 6,
            }}
          >
            User: <strong>{username}</strong>
          </Text>
        )}

        {error && (
          <Box sx={errorAlert} role="alert">
            {error}
          </Box>
        )}

        {message && (
          <Box sx={successAlert} role="status">
            {message}
          </Box>
        )}

        <Box as="form" sx={form} onSubmit={handleVerify}>
          <HStack sx={pinContainer}>
            {otp.map((digit, index) => (
              <Input
                key={index}
                ref={(el) => (inputRefs.current[index] = el)}
                value={digit}
                maxLength={1}
                type="text"
                inputMode="numeric"
                autoComplete={index === 0 ? "one-time-code" : "off"}
                aria-label={`OTP digit ${index + 1}`}
                sx={pinInput}
                onChange={(e) => handleChange(e.target.value, index)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                onPaste={handlePaste}
                isDisabled={loading || resending}
              />
            ))}
          </HStack>

          <PrimaryButton
            mt={6}
            type="submit"
            isLoading={loading}
            loadingText="Verifying..."
            isDisabled={resending}
          >
            Verify OTP
          </PrimaryButton>
        </Box>

        <Box textAlign="center" mt={5}>
          {timeLeft > 0 ? (
            <Text
              variant="muted"
              sx={{
                fontSize: "13px",
                textAlign: "center",
              }}
            >
              Resend OTP available in{" "}
              <Box
                as="span"
                display="inline"
                color="primary"
                fontWeight="700"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {formatTime(timeLeft)}
              </Box>
            </Text>
          ) : (
            <Text
              variant="muted"
              sx={{
                fontSize: "13px",
                textAlign: "center",
              }}
            >
              Didn't receive the OTP? You can resend it now.
            </Text>
          )}
        </Box>

        <SecondaryButton
          mt={3}
          type="button"
          isLoading={resending}
          loadingText="Sending..."
          isDisabled={!canResend}
          onClick={handleResend}
        >
          Resend OTP
        </SecondaryButton>

        <SecondaryButton
          mt={3}
          type="button"
          variant="ghost"
          isDisabled={loading || resending}
          onClick={() => navigate("/login")}
        >
          Back to Login
        </SecondaryButton>
      </Box>
    </Box>
  );
};

export default VerifyOTP;
