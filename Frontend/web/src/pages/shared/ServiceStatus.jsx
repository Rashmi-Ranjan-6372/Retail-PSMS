import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Box, Button, Flex, Heading, Icon, Stack, Text } from "@chakra-ui/react";
import { FiActivity, FiRefreshCw, FiServer, FiTool, FiWifiOff } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { checkAvailability, getStatus, subscribe } from "../../api/availability";
import { colors } from "../../styles/common/colors";

const pages = {
  "server-down": {
    icon: FiServer,
    label: "Connection interrupted",
    title: "We can’t reach the server",
    message: "Check your connection and try again. If other sites work, the service may be temporarily unavailable.",
    tone: "orange",
  },
  maintenance: {
    icon: FiTool,
    label: "Scheduled maintenance",
    title: "Maintenance in progress",
    message: "The system is temporarily unavailable while updates are being made. Please check again in a few minutes.",
    tone: "teal",
  },
  offline: {
    icon: FiWifiOff,
    label: "No internet connection",
    title: "You’re offline",
    message: "Reconnect to Wi-Fi or mobile data, then check the connection again.",
    tone: "blue",
  },
};

export function StatusPage({ type, preview = false }) {
  const navigate = useNavigate();
  const page = pages[type];
  const [checking, setChecking] = useState(false);
  const [attempted, setAttempted] = useState(false);

  async function retry() {
    setChecking(true);
    const next = await checkAvailability();
    setChecking(false);
    setAttempted(true);
    if (preview && !next) {
      navigate(localStorage.getItem("accessToken") ? "/dashboard" : "/login", { replace: true });
    }
  }

  return (
    <Flex minH="100dvh" p={{ base: 4, md: 8 }} bg={colors.background} color={colors.textPrimary}
      bgImage="radial-gradient(ellipse at top left, rgba(13,148,136,.14), transparent 65%)">
      <Box m="auto" w="full" maxW="30rem">
        <Flex align="center" gap={2} mb={4} color={colors.textAccent} fontWeight="bold">
          <FiActivity /> Retail PSMS
        </Flex>
        <Stack spacing={5} p={{ base: 5, md: 8 }} bg={colors.surface} borderWidth="1px"
          borderColor={colors.borderLight} rounded="2xl" shadow="xl">
          <Flex align="center" gap={3}>
            <Flex boxSize={12} rounded="xl" align="center" justify="center" flexShrink={0}
              bg={page.tone + ".50"} color={page.tone + ".700"}>
              <Icon as={page.icon} boxSize={6} />
            </Flex>
            <Text fontSize="sm" fontWeight="semibold">{page.label}</Text>
          </Flex>
          <Box>
            <Heading as="h1" size="lg" mb={3}>{page.title}</Heading>
            <Text color={colors.textSecondary}>{page.message}</Text>
          </Box>
          {!preview && <Text fontSize="sm" color={colors.textSecondary}>
            If you just submitted a transaction, check its history before submitting it again.
          </Text>}
          <Button colorScheme="teal" leftIcon={<FiRefreshCw />} isLoading={checking}
            loadingText="Checking" onClick={retry}>Try again</Button>
          <Text role="status" fontSize="sm" color={colors.textSecondary} sx={{ "&:empty": { display: "none" } }}>
            {attempted && !checking && "Still unavailable. Please try again later."}
          </Text>
        </Stack>
      </Box>
    </Flex>
  );
}

export function ServiceMonitor() {
  const status = useSyncExternalStore(subscribe, getStatus);
  const dialog = useRef(null);
  const [billing, setBilling] = useState(false);
  useEffect(() => {
    const change = event => setBilling(event.detail);
    window.addEventListener("billing-ready", change);
    return () => window.removeEventListener("billing-ready", change);
  }, []);

  useEffect(() => {
    const check = () => { void checkAvailability(); };
    check();
    window.addEventListener("offline", check);
    window.addEventListener("online", check);
    return () => {
      window.removeEventListener("offline", check);
      window.removeEventListener("online", check);
    };
  }, []);

  useEffect(() => {
    const node = dialog.current;
    if (status && (!billing || status === "maintenance")) node.showModal();
    return () => node.close();
  }, [billing, status]);

  return (
    <dialog ref={dialog} aria-label="Service availability" onCancel={event => event.preventDefault()}
      style={{ width: "100%", height: "100dvh", maxWidth: "none", maxHeight: "none", padding: 0, border: 0 }}>
      {status && <StatusPage type={status} />}
    </dialog>
  );
}
