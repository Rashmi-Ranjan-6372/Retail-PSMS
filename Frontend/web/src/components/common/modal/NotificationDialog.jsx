import { useState } from "react";
import { Stack, Text } from "@chakra-ui/react";
import { TextInput, SelectInput } from "../inputs";
import { BaseButton, PrimaryButton } from "../buttons";
import AppModal from "./AppModal";
import ConfirmModal from "./ConfirmModal";

function reminderTime(choice, custom) {
  if (choice === "custom") return new Date(custom);
  if (choice === "hour") return new Date(Date.now() + 3600000);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(9, 0, 0, 0);
  return tomorrow;
}

export default function NotificationDialog({ action, item, busy, close, submit }) {
  const [choice, setChoice] = useState("hour");
  const [value, setValue] = useState("");
  const title = {
    delete: "Move to Trash", snooze: "Snooze", approve: "Approve request",
    reject: item.expense ? "Cancel expense" : "Reject request",
  }[action];

  if (action === "delete" || action === "approve") {
    return (
      <ConfirmModal
        isOpen title={title} isDestructive={action === "delete"}
        message={action === "approve" ? item.message :
          `Move ${item.ids ? item.ids.length + " notifications" : "“" + item.title + "”"} to Trash for 30 days?`}
        confirmText={title} isLoading={busy} onClose={close} onConfirm={() => submit()}
      />
    );
  }

  const snooze = action === "snooze";
  function save(event) {
    event.preventDefault();
    const date = reminderTime(choice, value);
    if (snooze && !(date > new Date())) return;
    submit(snooze ? date.toISOString() : value.trim());
  }

  return (
    <AppModal isOpen title={title} onClose={close} size="md">
      <Stack as="form" spacing={5} onSubmit={save}>
        <Text>{item.message}</Text>
        {snooze && (
          <SelectInput label="Remind me" value={choice} onChange={e => setChoice(e.target.value)}>
            <option value="hour">In one hour</option>
            <option value="tomorrow">Tomorrow at 9 AM</option>
            <option value="custom">Custom date and time</option>
          </SelectInput>
        )}
        {snooze && choice === "custom" && (
          <TextInput type="datetime-local" label="Reminder time" isRequired
            value={value} onChange={e => setValue(e.target.value)}
            helperText="Choose a future date and time." />
        )}
        {!snooze && (
          <TextInput label="Reason" isRequired maxLength={500}
            value={value} onChange={e => setValue(e.target.value)} />
        )}
        <PrimaryButton type="submit" isLoading={busy}
          isDisabled={snooze ? !(reminderTime(choice, value) > new Date()) : !value.trim()}>
          {title}
        </PrimaryButton>
        <BaseButton onClick={close}>Back</BaseButton>
      </Stack>
    </AppModal>
  );
}
