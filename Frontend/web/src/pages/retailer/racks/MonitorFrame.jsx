import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Flex, Modal, ModalBody, ModalContent, Text } from "@chakra-ui/react";
import { FiMaximize, FiMinimize } from "react-icons/fi";
import { colors } from "../../../styles/common/colors";

export default function MonitorFrame({ branchName, synced, syncError, children }) {
  const [expanded, setExpanded] = useState(false);
  const ownsScreen = useRef(false);
  useEffect(() => {
    function changed() {
      if (!document.fullscreenElement && ownsScreen.current) {
        ownsScreen.current = false;
        setExpanded(false);
      }
    }
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      if (ownsScreen.current && document.fullscreenElement === document.documentElement) {
        document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  function toggle() {
    if (expanded) {
      if (ownsScreen.current && document.fullscreenElement === document.documentElement) {
        document.exitFullscreen().catch(() => {});
      }
      ownsScreen.current = false;
    } else if (document.fullscreenEnabled && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      // Keep the full-window view on tablets that decline native fullscreen.
      ownsScreen.current = true;
      document.documentElement.requestFullscreen().catch(() => { ownsScreen.current = false; });
    }
    setExpanded(!expanded);
  }

  const controls = <Flex align="center" justify="space-between" gap={3} wrap="wrap" mb={3}>
    {expanded && <Text fontSize="lg" fontWeight="bold">Rack monitor · {branchName}</Text>}
    <Text fontSize="sm" color={colors.textSecondary}>Updated {synced?.toLocaleTimeString()} · Refreshes every 30 seconds</Text>
    <Button variant="outline" colorScheme="teal" leftIcon={expanded ? <FiMinimize /> : <FiMaximize />} onClick={toggle}>
      {expanded ? "Exit full screen" : "Full screen"}
    </Button>
  </Flex>;
  const content = <>{controls}
    {syncError && <Alert status="warning" mb={3}>Showing the last successful update. Retrying automatically. {syncError}</Alert>}
    {children(expanded)}
  </>;
  if (!expanded) return content;
  return <Modal isOpen onClose={toggle} size="full" scrollBehavior="inside">
    <ModalContent aria-label="Rack monitor" m={0} rounded={0} bg={colors.background} height="100dvh" maxH="100dvh">
      <ModalBody p={{ base: 3, md: 5 }}><Box className="rack-page">{content}</Box></ModalBody>
    </ModalContent>
  </Modal>;
}
