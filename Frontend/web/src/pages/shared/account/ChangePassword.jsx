import { useState } from "react";
import { Stack } from "@chakra-ui/react";
import { FaKey } from "react-icons/fa";
import useAuth from "../../../hooks/useAuth";
import { forgotPassword } from "../../../api/authAPI";
import {
  Alert,
  DashboardPanel,
  PrimaryButton,
  Text,
} from "../../../components/common";
import { spacing } from "../../../styles/common/spacing";

export default function ChangePassword() {
  const { user } = useAuth();
  const [state, setState] = useState("idle");

  async function requestReset() {
    setState("loading");
    try {
      const { data } = await forgotPassword({ email: user.email });
      setState(data.success ? "sent" : "error");
    } catch {
      setState("error");
    }
  }

  return (
    <DashboardPanel title="Change Password" icon={FaKey} tone="violet">
      <Stack spacing={spacing.lg}>
        {!user?.email ? (
          <Alert status="warning">
            Contact your administrator to add a registered email.
          </Alert>
        ) : (
          <>
            <Text>
              Send a reset link and a one-time code to {user.email}. Requesting
              a new link replaces any previous link.
            </Text>
            {state === "sent" && (
              <Alert status="success">
                Open the link in your email and enter the code within 10
                minutes.
              </Alert>
            )}
            {state === "error" && (
              <Alert status="error">
                Could not request a password reset. Please retry.
              </Alert>
            )}
            <PrimaryButton
              isLoading={state === "loading"}
              onClick={requestReset}
            >
              {state === "sent"
                ? "Send a new link and code"
                : "Send reset link and code"}
            </PrimaryButton>
          </>
        )}
      </Stack>
    </DashboardPanel>
  );
}
