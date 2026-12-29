import { DeleteIcon } from "@chakra-ui/icons";
import { Box, Checkbox, Flex, LinkBox, LinkOverlay, Text } from "@chakra-ui/react";
import {
  BsArchive, BsArrowCounterclockwise, BsBell, BsCheckCircle, BsClock,
  BsEnvelopeOpen, BsInbox, BsPinAngle, BsPinAngleFill, BsReply,
  BsHandThumbsUp, BsXCircle, BsCreditCard, BsBoxSeam, BsReceipt, BsShieldCheck,
} from "react-icons/bs";
import { Link } from "react-router-dom";

import {
  cardBase,
  clickableCard,
  notificationCard,
  notificationDeleteButton,
  notificationActionButton,
  notificationTimestamp,
} from "../../../styles/components/cards";
import { PanelIcon } from "../dashboard/DashboardPanel";
import { tones } from "../../../styles/components/layout/dashboardPanels";
import { IconButton } from "../buttons";
import { StatusBadge } from "../badges";
import BaseCard from "./BaseCard";

const priorityColors = { critical: "danger", high: "warning", normal: "info", low: "inactive" };

function notificationIcon(item) {
  const type = item.notification_type;
  if (type.startsWith("subscription") || item.title.startsWith("Subscription pause")) return BsCreditCard;
  if (["low_stock", "expiry_soon", "expired_product", "stock_transfer_received"].includes(type)) return BsBoxSeam;
  if (type.startsWith("backup")) return BsShieldCheck;
  if (type.startsWith("payment") || item.expense) return BsReceipt;
  return BsBell;
}

function CardActions({ item, disabled, onAction }) {
  const review = item.expense || item.pause;

  function button(action, label, Icon) {
    return (
      <IconButton
        sx={action === "reject" ? notificationDeleteButton : notificationActionButton}
        icon={<Icon />}
        title={label}
        aria-label={`${label}: ${item.title}`}
        isDisabled={disabled}
        onClick={() => onAction(action, item)}
      />
    );
  }

  if (item.deleted_at) return button("undo", "Restore from Trash", BsReply);
  if (item.archived) return button("restore", "Restore to inbox", BsInbox);
  if (new Date(item.snoozed_until) > new Date()) return button("wake", "Wake now", BsBell);

  return (
    <>
      {item.pinned ? button("unpin", "Unpin", BsPinAngleFill) : button("pin", "Pin", BsPinAngle)}
      {button("snooze", "Snooze", BsClock)}
      {button("archive", "Archive", BsArchive)}
      {!review && (item.resolved
        ? button("reopen", "Reopen", BsArrowCounterclockwise)
        : button("resolve", "Resolve", BsCheckCircle))}
      {review && !item.resolved && button("approve", "Approve", BsHandThumbsUp)}
      {review && !item.resolved && button("reject", item.expense ? "Cancel expense" : "Reject", BsXCircle)}
    </>
  );
}

export default function NotificationCard({
  item, compact, path, selected, disabled, onSelect, onAction, onNavigate,
}) {
  const openNotification = () => {
    if (!item.is_read && !disabled) onAction("read", item);
    onNavigate?.();
  };

  const tone = { high: "amber", critical: "rose", low: "blue" }[item.priority] || "teal";
  const timestamp = new Date(item.created_at).toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  });

  return (
    <BaseCard as={LinkBox} styles={path ? clickableCard : cardBase}
      sx={compact ? { ...notificationCard, p: 3, fontSize: "13px" } : notificationCard}
      data-selected={selected || undefined} data-unread={!item.is_read || undefined}>
      <Flex gap={compact ? 2 : 3} align="center" wrap="wrap">
        {onSelect && (
          <Checkbox
            position="relative" zIndex={1} colorScheme="teal"
            aria-label={`Select notification: ${item.title}`}
            isChecked={selected} isDisabled={disabled} onChange={() => onSelect(item.id)}
          />
        )}
        {!compact && (
          <Box display={{ base: "none", md: "block" }}>
            <PanelIcon icon={notificationIcon(item)} color={tones[tone][0]} />
          </Box>
        )}
        <Box flex={compact ? "1 1 100%" : { base: "1 1 70%", md: "1 1 18rem" }} minW={0}>
          <Flex align="center" gap={compact ? 1 : 2} wrap="wrap">
            <Text fontWeight={item.is_read ? "semibold" : "bold"} fontSize={compact ? "sm" : "md"}>
              {path ? (
                <LinkOverlay as={Link} to={path} onClick={openNotification}>{item.title}</LinkOverlay>
              ) : item.title}
            </Text>
            <StatusBadge status={priorityColors[item.priority]}>{item.priority_display}</StatusBadge>
            {item.pinned && <StatusBadge status="info">Pinned</StatusBadge>}
            {item.resolved && <StatusBadge status="success">Resolved</StatusBadge>}
            {!item.resolved && (item.expense || item.pause) && <StatusBadge status="warning">Pending</StatusBadge>}
          </Flex>
          <Text mt={1}>{item.message}</Text>
          <Text sx={notificationTimestamp}>
            <BsClock aria-hidden /> {timestamp}
            {item.snoozed_until && " · Reminder " + new Date(item.snoozed_until).toLocaleString()}
          </Text>
        </Box>
        <Flex position="relative" zIndex={1} align="center" wrap="wrap" gap={compact ? 1 : 2} maxW="100%">
          {!item.deleted_at && !item.is_read && (
            <IconButton sx={notificationActionButton} icon={<BsEnvelopeOpen />} title="Mark as read"
              isDisabled={disabled} onClick={() => onAction("read", item)}
              aria-label={`Mark as read: ${item.title}`} />
          )}
          <CardActions item={item} disabled={disabled} onAction={onAction} />
          {!item.deleted_at && (
            <IconButton sx={notificationDeleteButton} icon={<DeleteIcon />} title="Delete notification"
              aria-label={`Delete notification: ${item.title}`} isDisabled={disabled}
              onClick={() => onAction("delete", item)} />
          )}
        </Flex>
      </Flex>
    </BaseCard>
  );
}
