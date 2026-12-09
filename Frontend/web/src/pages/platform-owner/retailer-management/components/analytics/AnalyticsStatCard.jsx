import { Box, Flex, Icon } from "@chakra-ui/react";
import { StatCard, Text } from "../../../../../components/common";
import {
  getStatCardStyle,
  getStatIconStyle,
  statContent,
  statIcon,
  statTitle,
  statValue,
} from "../../../../../styles/components/cards";

const AnalyticsStatCard = ({ item, value, index = 0 }) => (
  <StatCard
    sx={getStatCardStyle({
      accentColor: item.color,
      accentBackground: item.tint,
      animationDelay: `${index * 65}ms`,
    })}
  >
    <Flex sx={statContent}>
      <Box>
        <Text sx={statTitle}>{item.label}</Text>
        <Text sx={{ ...statValue, color: item.color }}>{value}</Text>
      </Box>
      <Flex sx={{ ...statIcon, ...getStatIconStyle(item.color, item.tint) }}>
        <Icon as={item.icon} boxSize={5} />
      </Flex>
    </Flex>
  </StatCard>
);

export default AnalyticsStatCard;
