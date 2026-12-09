import { Box, Flex, Text } from "@chakra-ui/react";
import { colors } from "../../../styles/common/colors";

const LineChart = ({ data = [], color = colors.primary, formatValue = (value) => value }) => {
  const width = Math.max(360, data.length * 64);
  const height = 190;
  const paddingX = 22;
  const paddingY = 24;
  const maxValue = Math.max(1, ...data.map((item) => Number(item.value) || 0));
  const points = data.map((item, index) => {
    const x = data.length < 2 ? width / 2 : paddingX + (index * (width - paddingX * 2)) / (data.length - 1);
    const y = height - paddingY - ((Number(item.value) || 0) / maxValue) * (height - paddingY * 2);
    return { ...item, x, y };
  });

  if (!data.length) {
    return <Flex minH="220px" align="center" justify="center" color={colors.textSecondary}>No registration dates available.</Flex>;
  }

  return (
    <Box overflowX="auto" overflowY="hidden">
      <Box minW={`${Math.max(100, (width / Math.max(data.length, 1)) * 100)}%`}>
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="220" role="img" aria-label="Retailer registrations over time">
          {[0.25, 0.5, 0.75, 1].map((fraction) => {
            const y = height - paddingY - fraction * (height - paddingY * 2);
            return <line key={fraction} x1={paddingX} x2={width - paddingX} y1={y} y2={y} stroke={colors.borderLight} strokeDasharray="4 6" />;
          })}
          {points.length > 1 && (
            <polygon
              points={`${points[0].x},${height - paddingY} ${points.map(({ x, y }) => `${x},${y}`).join(" ")} ${points[points.length - 1].x},${height - paddingY}`}
              fill={color}
              fillOpacity=".10"
            />
          )}
          {points.length > 1 && (
            <polyline points={points.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          )}
          {points.map((point) => (
            <g key={point.label}>
              <circle cx={point.x} cy={point.y} r="5" fill={colors.surface} stroke={color} strokeWidth="3">
                <title>{`${point.label}: ${formatValue(point.value)}`}</title>
              </circle>
              <text x={point.x} y={height - 2} fill={colors.textSecondary} fontSize="10" textAnchor="middle">{point.label}</text>
              <text x={point.x} y={point.y - 12} fill={colors.textPrimary} fontSize="10" fontWeight="700" textAnchor="middle">{formatValue(point.value)}</text>
            </g>
          ))}
        </svg>
      </Box>
      <Text srOnly>Each point shows the number of retailer registrations for the labeled month.</Text>
    </Box>
  );
};

export default LineChart;
