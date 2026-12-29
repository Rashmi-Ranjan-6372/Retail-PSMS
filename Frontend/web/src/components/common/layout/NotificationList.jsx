import { BsTrash, BsReply, BsChevronDown } from "react-icons/bs";
import { Fragment, useState } from "react";
import { Badge, Checkbox, Divider, Flex, Stack, Text } from "@chakra-ui/react";

import NotificationHeader from "./NotificationHeader";
import { Alert } from "../alerts";
import { BaseButton, OutlineButton } from "../buttons";
import { NotificationCard } from "../cards";
import NotificationFilters from "../filters/NotificationFilters";
import { Spinner } from "../loaders";
import NotificationDialog from "../modal/NotificationDialog";
import useNotificationList from "../../../pages/shared/notifications/useNotificationList";
import groupNotifications from "../../../pages/shared/notifications/groupNotifications";

export default function NotificationList({ notifications, limit, onNavigate }) {
  const { summary, getPath } = notifications;
  const { items, types, filters, filter, loading, updating, error, act, undo, more, loadMore } =
    useNotificationList(notifications, limit);
  const [dialog, setDialog] = useState(null);
  const [selected, setSelected] = useState([]);
  const ids = items.filter(item => selected.includes(item.id)).map(item => item.id);
  const busy = loading || updating;
  const selectable = !limit && filters.folder !== "trash";

  function toggle(id) {
    setSelected(previous => previous.includes(id)
      ? previous.filter(key => key !== id) : [...previous, id]);
  }

  function handleAction(action, item) {
    if (["delete", "approve", "reject", "snooze"].includes(action)) {
      setDialog({ action, item });
    } else {
      act(action, item);
    }
  }

  async function submit(value) {
    const done = await act(dialog.action, dialog.item, value);
    if (done) setSelected([]);
    setDialog(null);
  }

  return (
    <Stack spacing={limit ? 3 : 4} w="100%">
      <NotificationHeader summary={summary} compact={limit} busy={busy}
        canMarkAll={!Object.keys(filters).length} onRead={() => act("read")} />
      <NotificationFilters filters={filters} types={types} compact={limit}
        onChange={(key, value) => { setSelected([]); filter(key, value); }} />
      {selectable && items.length > 0 && (
        <Flex align="center" justify="space-between" wrap="wrap" gap={2}>
          <Checkbox size="sm" colorScheme="teal" isDisabled={busy}
            isChecked={ids.length === items.length}
            isIndeterminate={ids.length > 0 && ids.length < items.length}
            onChange={event => setSelected(event.target.checked ? items.map(item => item.id) : [])}>
            Select all loaded ({items.length})
          </Checkbox>
          {ids.length > 0 && <BaseButton leftIcon={<BsTrash />} size="sm" colorScheme="red" variant="outline" isDisabled={busy}
            onClick={() => handleAction("delete", { ids })}>
            Delete selected ({ids.length})
          </BaseButton>}
        </Flex>
      )}
      {undo.length > 0 && (
        <Flex align="center" gap={2}>
          <Text fontSize="sm">Moved to Trash ({undo.length})</Text>
          <BaseButton leftIcon={<BsReply />} size="xs" isDisabled={busy} onClick={() => act("undo", { ids: undo })}>Undo</BaseButton>
        </Flex>
      )}
      {error && <Alert status="error">{error}</Alert>}
      {loading && <Spinner size="sm" aria-label="Loading notifications" />}
      {!loading && !error && !items.length && <Text fontSize="sm">No notifications here.</Text>}
      {groupNotifications(items).map(([label, rows]) => (
        <Fragment key={label}>
          <Flex align="center" gap={3}>
            <Text as="h2" whiteSpace="nowrap" fontSize="sm" fontWeight="bold">{label}</Text>
            <Badge colorScheme="teal" borderRadius="full" px={2}>{rows.length}</Badge>
            <Divider />
          </Flex>
          {rows.map(item => (
            <NotificationCard key={item.id} item={item} compact={Boolean(limit)}
              path={item.deleted_at ? null : getPath(item)}
              selected={selected.includes(item.id)} disabled={busy}
              onSelect={selectable ? toggle : undefined}
              onAction={handleAction} onNavigate={onNavigate} />
          ))}
        </Fragment>
      ))}
      {!limit && more && (
        <OutlineButton leftIcon={<BsChevronDown />} isDisabled={busy} onClick={loadMore}>Load older notifications</OutlineButton>
      )}
      {dialog && (
        <NotificationDialog {...dialog} busy={updating} submit={submit}
          close={() => !updating && setDialog(null)} />
      )}
    </Stack>
  );
}
