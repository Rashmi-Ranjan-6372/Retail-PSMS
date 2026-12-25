import { Link } from "react-router-dom";
import { Box, Button, Flex, Spinner, Stack, Text } from "@chakra-ui/react";

export default function NotificationList({ notifications, limit, onNavigate }) {
  const { items, unreadCount, loading, updating, error, markRead } = notifications;
  const visibleItems = limit ? items.slice(0, limit) : items;

  return (
    <Stack spacing={3}>
      <Flex align="center" justify="space-between" gap={2}>
        <Text fontWeight="semibold">Notifications</Text>
        <Button size="xs" variant="ghost" isDisabled={!unreadCount || updating || loading}
          onClick={() => markRead()}>
          Mark all as read
        </Button>
      </Flex>
      {error && <Text role="alert" fontSize="sm">{error}</Text>}
      {loading && <Spinner size="sm" aria-label="Loading notifications" />}
      {!loading && !error && !visibleItems.length && <Text fontSize="sm">No notifications yet.</Text>}
      {visibleItems.map((item) => (
        <Box key={item.id} p={3} borderWidth="1px" borderRadius="md">
          <Flex align="start" justify="space-between" gap={2}>
            <Text fontSize="sm" fontWeight="semibold" overflowWrap="anywhere">{item.title}</Text>
            {!item.is_read && (
              <Button size="xs" variant="ghost" isDisabled={updating || loading}
                onClick={() => markRead(item.id)} aria-label={`Mark as read: ${item.title}`}>
                Mark read
              </Button>
            )}
          </Flex>
          <Text fontSize="sm" overflowWrap="anywhere">{item.message}</Text>
          {item.notification_type === "expense_request" && (
            <Button as={Link} to="/expenses/approvals" size="sm" variant="link" colorScheme="teal"
              onClick={() => {
                if (!item.is_read) markRead(item.id);
                onNavigate?.();
              }}>
              Review pending expenses
            </Button>
          )}
          <Text fontSize="xs" mt={1} color="gray.500" _dark={{ color: "var(--app-text-muted)" }}>
            {new Date(item.created_at).toLocaleString()}
          </Text>
        </Box>
      ))}
      {!limit && notifications.nextPage && (
        <Button size="sm" variant="outline" isDisabled={loading || updating}
          onClick={() => notifications.load(notifications.nextPage)}>
          Load older notifications
        </Button>
      )}
    </Stack>
  );
}
