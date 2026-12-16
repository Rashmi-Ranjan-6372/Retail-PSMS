import { useState } from "react";
import { Alert, Button, Code, Heading, ListItem, OrderedList, Stack, Text } from "@chakra-ui/react";
import api from "../../../api/api";
import { ENDPOINTS } from "../../../api/endpoints";
import { PasswordInput } from "../../../components/common/inputs";

export default function RecoveryCodes({ onActivity }) {
  const [codes, setCodes] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = new FormData(form).get("password");
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post(ENDPOINTS.SMTP_CODES, { password });
      setCodes(data.codes);
      onActivity?.();
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.detail || "Could not generate codes.");
    } finally {
      form.reset();
      setBusy(false);
    }
  }

  return (
    <Stack spacing={3} borderTopWidth="1px" pt={4}>
      <Heading size="sm">SMTP recovery codes</Heading>
      <Text fontSize="sm">
        If login emails stop arriving, a recovery code lets you restore email delivery
        before signing in. Only platform owners can use this feature.
      </Text>
      {codes.length ? (
        <>
          <Alert status="warning" fontSize="sm">
            Save all five codes in a password manager before leaving this page.
            You can only view them once. Keep them private.
          </Alert>
          {codes.map(code => <Code key={code} p={2} overflowWrap="anywhere">{code}</Code>)}
          <Text fontSize="sm">
            If OTP delivery fails after you enter your login credentials, select <strong>Platform owner email recovery</strong> on
            the login page. Enter your username, login password and one unused code.
          </Text>
          <Button size="sm" alignSelf="start" onClick={() => setCodes([])}>I saved my codes</Button>
        </>
      ) : (
        <Stack as="form" onSubmit={generate} spacing={3}>
          <OrderedList spacing={1} fontSize="sm" pl={2}>
            <ListItem>Enter your login password and select <strong>Generate new recovery codes</strong>.</ListItem>
            <ListItem>Save all five codes in a password manager. Each code works once.</ListItem>
            <ListItem>Sign in with your username and password. If OTP delivery fails, choose <strong>Platform owner email recovery</strong> on the login page.</ListItem>
          </OrderedList>
          <Text fontSize="sm" fontWeight="medium">
            Generating a new set or changing your login password invalidates all previous codes.
          </Text>
          {error && <Alert status="error">{error}</Alert>}
          <PasswordInput label="Confirm your login password" name="password" autoComplete="current-password" isRequired />
          <Button type="submit" size="sm" alignSelf="start" isLoading={busy}>Generate new recovery codes</Button>
        </Stack>
      )}
    </Stack>
  );
}
