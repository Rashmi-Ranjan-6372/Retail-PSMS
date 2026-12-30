import { ringBell, pulseBadge } from "../../../styles/common/animations";
import { useEffect, useRef } from "react";
import { BsArrowRight } from "react-icons/bs";
import {
  Box, Button, IconButton, Popover, PopoverBody, PopoverContent, PopoverTrigger, Portal,
} from "@chakra-ui/react";
import { FaBell } from "react-icons/fa";
import { Link } from "react-router-dom";

import navbar from "../../../styles/components/layout/navbar";
import { layoutScale } from "../../../styles/components/layout/layout";
import { notificationBadge } from "../../../styles/components/badges";
import { notificationButton } from "../../../styles/components/buttons";
import NotificationList from "./NotificationList";

export default function NotificationBell({ notifications }) {
  const { unreadCount, refresh, preferences, summary } = notifications;
  const button = useRef(null);
  const badge = useRef(null);
  const previous = useRef(null);

  useEffect(() => {
    if (summary.unread_count == null) return;
    const last = previous.current;
    previous.current = summary;
    if (!last || summary.quiet) return;

    // A new message can replace a read one between polls.
    if (summary.unread_count > last.unread_count ||
        Date.parse(summary.latest_unread_at) > Date.parse(last.latest_unread_at)) {
      ringBell(button.current);
      pulseBadge(badge.current);
    }
  }, [summary]);

  return (
    <Popover placement="bottom-end" onOpen={refresh} isLazy lazyBehavior="keepMounted">
      {({ onClose }) => (
        <>
          <Box sx={navbar.notificationWrapper}>
            <PopoverTrigger>
              <IconButton
                aria-label={preferences.badge ? `Notifications, ${unreadCount} unread` : "Notifications"}
                icon={<FaBell />}
                ref={button}
                onClick={event => ringBell(event.currentTarget)}
                variant="ghost"
                sx={notificationButton}
              />
            </PopoverTrigger>
            {preferences.badge && unreadCount > 0 && (
              <Box ref={badge} sx={notificationBadge} aria-hidden="true">{unreadCount > 99 ? "99+" : unreadCount}</Box>
            )}
          </Box>
          <Portal>
            <PopoverContent sx={layoutScale} zIndex="popover" aria-label="Recent notifications"
              w="min(calc(360px * var(--layout-scale, 1)), calc(100vw - 24px))">
              <PopoverBody sx={{ zoom: "var(--layout-scale, 1)" }} p={0} minH={0}
                display="flex" flexDirection="column" fontSize="sm"
                maxH="min(32rem, calc((100dvh - 92px) / var(--layout-scale, 1)))">
                <Box overflowY="auto" overscrollBehavior="contain" minH={0} p={3}>
                  <NotificationList notifications={notifications} limit={preferences.limit} onNavigate={onClose} />
                </Box>
                <Button rightIcon={<BsArrowRight />} as={Link} to="/notifications" variant="link"
                  size="sm" alignSelf="start" flexShrink={0} mx={3} my={2} onClick={onClose}>
                  View all notifications
                </Button>
              </PopoverBody>
            </PopoverContent>
          </Portal>
        </>
      )}
    </Popover>
  );
}
