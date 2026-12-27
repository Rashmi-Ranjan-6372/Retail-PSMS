import { BsArrowRight } from "react-icons/bs";
import {
  Box, Button, IconButton, Popover, PopoverBody, PopoverContent, PopoverTrigger, Portal,
} from "@chakra-ui/react";
import { FaBell } from "react-icons/fa";
import { Link } from "react-router-dom";

import navbar from "../../../styles/components/layout/navbar";
import { notificationBadge } from "../../../styles/components/badges";
import { notificationButton } from "../../../styles/components/buttons";
import NotificationList from "./NotificationList";

export default function NotificationBell({ notifications }) {
  const { unreadCount, refresh, preferences } = notifications;

  return (
    <Popover placement="bottom-end" onOpen={refresh} isLazy lazyBehavior="keepMounted">
      {({ onClose }) => (
        <>
          <Box sx={navbar.notificationWrapper}>
            <PopoverTrigger>
              <IconButton
                aria-label={preferences.badge ? `Notifications, ${unreadCount} unread` : "Notifications"}
                icon={<FaBell />}
                variant="ghost"
                sx={notificationButton}
              />
            </PopoverTrigger>
            {preferences.badge && unreadCount > 0 && (
              <Box sx={notificationBadge} aria-hidden="true">{unreadCount > 99 ? "99+" : unreadCount}</Box>
            )}
          </Box>
          <Portal>
            <PopoverContent w="min(24rem, calc(100vw - 2rem))" zIndex="popover" aria-label="Recent notifications">
              <PopoverBody p={3} maxH="min(70dvh, 32rem)" overflowY="auto">
                <NotificationList notifications={notifications} limit={preferences.limit} onNavigate={onClose} />
                <Button rightIcon={<BsArrowRight />} as={Link} to="/notifications" variant="link" size="sm" mt={3} onClick={onClose}>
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
