import { Text } from "@chakra-ui/react";
import InsightCard from "../../../components/common/cards/InsightCard";
import BarChart from "../../../components/common/charts/BarChart";
import { colors } from "../../../styles/common/colors";

export default function BackupActivity({
  backupHistory,
  description = "Backups created over the last seven days.",
}) {
  const activity = Array.from({ length: 7 }, (_, offset) => {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - (6 - offset));
    const nextDay = new Date(day);
    nextDay.setDate(day.getDate() + 1);
    const count = backupHistory.filter((item) => {
      const createdAt = new Date(item.created_at);
      return createdAt >= day && createdAt < nextDay;
    }).length;
    return {
      label: day.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
      }),
      value: count,
    };
  });
  return (
    <InsightCard
      accentColor={colors.secondary}
      accentTint={colors.violetTint}
      sx={{ p: { base: 3, md: 4 }, mb: 4 }}
    >
      <Text fontSize="md" fontWeight="800" color={colors.textPrimary}>
        Backup activity
      </Text>
      <Text mt={1} mb={2} fontSize="sm" color={colors.textSecondary}>
        {description}
      </Text>
      <BarChart data={activity} color={colors.secondary} />
    </InsightCard>
  );
}
