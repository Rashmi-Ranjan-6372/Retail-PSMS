import { Box, Flex, Grid, Icon } from "@chakra-ui/react";
import { StatCard, Text } from "../../../components/common";
import {
  getStatCardStyle,
  getStatIconStyle,
  statContent,
  statIcon,
  statTitle,
  statValue,
} from "../../../styles/components/cards";

export default function DetailStats({ stats }) {
  return (
    <Grid
      templateColumns={{
        base: "1fr",
        sm: "repeat(2, 1fr)",
        xl: "repeat(4, 1fr)",
      }}
      gap={4}
      mb={6}
    >
      {stats.map((stat, index) => (
        <StatCard
          key={stat.label}
          sx={getStatCardStyle({
            accentColor: stat.color,
            accentBackground: stat.tint,
            animationDelay: `${index * 65}ms`,
          })}
        >
          <Flex sx={statContent} align="center">
            <Box minW={0} overflowWrap="anywhere">
              <Text sx={statTitle}>{stat.label}</Text>
              <Text sx={{ ...statValue, color: stat.color }}>{stat.value}</Text>
            </Box>
            <Flex
              sx={{ ...statIcon, ...getStatIconStyle(stat.color, stat.tint) }}
            >
              <Icon as={stat.icon} boxSize={5} />
            </Flex>
          </Flex>
        </StatCard>
      ))}
    </Grid>
  );
}
