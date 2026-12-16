import { useEffect } from "react";
import { Box } from "@chakra-ui/react";
import { useOutletContext } from "react-router-dom";

import NotificationList from "../../../components/common/layout/NotificationList";

export default function Notifications() {
  const { notifications } = useOutletContext();
  const { load } = notifications;

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Box maxW="48rem">
      <NotificationList notifications={notifications} />
    </Box>
  );
}
