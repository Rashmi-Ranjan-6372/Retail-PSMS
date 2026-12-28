import { useState } from "react";
import { Box, Checkbox, SimpleGrid, Stack, Text } from "@chakra-ui/react";
import { SelectInput, TextInput } from "../../../components/common";

const fields = {
  attempts: "Pause attempts",
  days: "Total pause days",
  minimum: "Minimum days",
  maximum: "Days per pause",
  cooldown: "Cooldown days",
};

export default function PausePolicy({ value, onChange }) {
  const [cycle, setCycle] = useState("monthly");
  const rules = value[cycle] ?? value.monthly;
  function change(key, next) {
    onChange({ ...value, [cycle]: { ...rules, [key]: next } });
  }
  return (
    <Box borderWidth="1px" borderRadius="lg" p={4}>
      <Stack spacing={4}>
        <Text fontWeight="bold">Subscription pause policy</Text>
        <SelectInput
          label="Billing cycle"
          value={cycle}
          onChange={(e) => setCycle(e.target.value)}
        >
          <option value="monthly">Monthly</option>
          <option value="quarterly">Quarterly</option>
          <option value="yearly">Yearly</option>
        </SelectInput>
        <Checkbox
          isChecked={rules.enabled}
          onChange={(e) => change("enabled", e.target.checked)}
        >
          Allow pauses
        </Checkbox>
        {rules.enabled && (
          <>
            <Checkbox
              isChecked={rules.approval}
              onChange={(e) => change("approval", e.target.checked)}
            >
              Require platform approval
            </Checkbox>
            <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3}>
              {Object.entries(fields).map(([key, label]) => (
                <TextInput
                  key={key}
                  label={label}
                  type="number"
                  min={key === "cooldown" ? 0 : 1}
                  max={365}
                  step={1}
                  value={rules[key]}
                  isRequired
                  onChange={(e) => change(key, e.target.value)}
                />
              ))}
            </SimpleGrid>
            <Text fontSize="xs">
              Limits apply per billing cycle. An early resume still counts as one
              attempt.
            </Text>
          </>
        )}
      </Stack>
    </Box>
  );
}
