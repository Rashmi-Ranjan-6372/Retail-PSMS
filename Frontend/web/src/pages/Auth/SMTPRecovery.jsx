import { useEffect, useState } from "react";
import { Alert, AlertIcon, Box, Button, Collapse, Heading, Link, Stack, Text, useDisclosure } from "@chakra-ui/react";
import api from "../../api/api";
import { ENDPOINTS } from "../../api/endpoints";
import { PasswordInput, TextInput } from "../../components/common/inputs";
import EmailSettings from "../shared/email/EmailSettings";

export default function SMTPRecovery({ onClose }) {
  const { isOpen, onToggle } = useDisclosure();
  const [grant, setGrant] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {

    const timer = setTimeout(() => {
      onClose();
    }, 300000);
    return () => clearTimeout(timer);
  }, [grant, onClose]);

  async function verify(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      const { data } = await api.post(ENDPOINTS.SMTP_RECOVERY_VERIFY, fields);
      setGrant(data.grant);
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.detail || "Verification failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box bg="gray.50" minH="100dvh" px={3} py={{ base: 5, md: 12 }}>
      <Stack spacing={5} maxW={grant ? "48rem" : "28rem"} mx="auto" p={{ base: 4, md: 7 }}
        bg="white" color="gray.800" borderRadius="xl" shadow="md">
        <Heading size="md">Platform owner email recovery</Heading>
        {error && <Alert status="error"><AlertIcon />{error}</Alert>}
        {grant ? (
          <>
            <Text fontSize="sm">
              Enter your email server settings and SMTP password, then select <strong>Test and activate</strong>.
              If the test fails, correct the settings and retry within the five-minute window.
              After activation, sign in again to request a new OTP.
            </Text>
            <EmailSettings embedded recoveryGrant={grant} onActivity={onClose} />
          </>
        ) : (
          <Stack as="form" onSubmit={verify} spacing={4}>
            <Text fontSize="sm">
              Enter your platform owner credentials and one unused <strong>32-character recovery code</strong>.
              This is a backup code you saved earlier. Your six-digit email OTP won’t work here.
            </Text>
            <Box>
              <Button type="button" variant="link" colorScheme="teal" size="sm"
                aria-expanded={isOpen} aria-controls="code-help" onClick={onToggle}>
                Where do I get a recovery code?
              </Button>
              <Collapse in={isOpen}>
                <Stack id="code-help" spacing={2} mt={2} p={3} bg="gray.50" borderRadius="md" fontSize="sm">
                  <Text>Check your password manager for the five codes you saved. There is no default code.</Text>
                  <Text>
                    If you’re still signed in, open <strong>Settings → Platform Email → SMTP recovery codes</strong>.
                    Confirm your login password, generate a new set and save all five codes.
                    This replaces any old codes.
                  </Text>
                  <Text>
                    If you’re signed out and have no unused codes, ask another platform owner
                    or your server administrator to restore email delivery.
                  </Text>
                </Stack>
              </Collapse>
            </Box>
            <TextInput label="Username" name="username" autoComplete="username" isRequired />
            <PasswordInput label="Password" name="password" autoComplete="current-password" isRequired />
            <TextInput label="Recovery code" name="code" type="password" autoComplete="off" isRequired />
            <Text fontSize="sm">
              Have your SMTP password ready. Successful verification uses up the code
              and gives you five minutes to update email settings.
            </Text>
            <Button type="submit" isLoading={busy} colorScheme="teal">Verify and continue</Button>
          </Stack>
        )}
        <Link color="teal.700" as="button" type="button" onClick={onClose}>Back to login</Link>
      </Stack>
    </Box>
  );
}
