import { Box, Flex, HStack, Icon, VStack } from "@chakra-ui/react";
import { InsightCard, Text } from "../../../../../components/common";
import { colors } from "../../../../../styles/common/colors";

const RetailerInsightCard = ({
  title,
  subtitle,
  icon,
  color,
  tint,
  retailers = [],
  metric,
  emptyMessage,
}) => (
  <InsightCard accentColor={color} accentTint={tint}>
    <HStack align="start" spacing={3} mb={1}>
      <Flex
        boxSize={9}
        flexShrink={0}
        align="center"
        justify="center"
        borderRadius="lg"
        color={color}
        bg={`${color}18`}
      >
        <Icon as={icon} />
      </Flex>
      <Box minW="0">
        <Text fontWeight="800" color={colors.textPrimary}>{title}</Text>
        <Text mt={1} fontSize="xs" color={colors.textSecondary}>{subtitle}</Text>
      </Box>
    </HStack>
    <VStack align="stretch" spacing={0} mt={3}>
      {retailers.length ? (
        retailers.map((retailer, index) => (
          <Flex
            key={retailer.id}
            align="center"
            justify="space-between"
            gap={3}
            py={2.5}
            borderTop="1px solid"
            borderColor={colors.borderLight}
          >
            <HStack minW="0" spacing={2.5}>
              <Flex
                boxSize={7}
                flexShrink={0}
                align="center"
                justify="center"
                borderRadius="full"
                bg={colors.glassMedium}
                color={color}
                fontSize="xs"
                fontWeight="800"
              >
                {index + 1}
              </Flex>
              <Box minW="0">
                <Text fontSize="sm" fontWeight="700" color={colors.textPrimary} noOfLines={1}>
                  {retailer.name || "Unnamed retailer"}
                </Text>
                <Text fontSize="xs" color={colors.textSecondary} noOfLines={1}>
                  {retailer.plan_name || "No plan"}
                </Text>
              </Box>
            </HStack>
            <Text flexShrink={0} textAlign="right" fontSize="xs" fontWeight="700" color={colors.textSecondary}>
              {metric(retailer)}
            </Text>
          </Flex>
        ))
      ) : (
        <Text mt={4} py={2} fontSize="sm" color={colors.textSecondary}>
          {emptyMessage}
        </Text>
      )}
    </VStack>
  </InsightCard>
);

export default RetailerInsightCard;
