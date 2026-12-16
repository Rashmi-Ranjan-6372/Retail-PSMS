import { InsightCard, Text } from "../../../../../components/common";
import { colors } from "../../../../../styles/common/colors";

const AnalyticsChartCard = ({
  title,
  subtitle,
  accentColor,
  accentTint,
  sx = {},
  children,
}) => (
  <InsightCard
    accentColor={accentColor}
    accentTint={accentTint}
    sx={{ p: { base: 4, md: 5 }, ...sx }}
  >
    <Text fontSize="md" fontWeight="800" color={colors.textPrimary}>
      {title}
    </Text>
    <Text mt={1} mb={4} fontSize="sm" color={colors.textSecondary}>
      {subtitle}
    </Text>
    {children}
  </InsightCard>
);

export default AnalyticsChartCard;
