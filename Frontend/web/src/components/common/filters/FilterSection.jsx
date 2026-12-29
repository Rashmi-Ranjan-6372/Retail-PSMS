import { Flex, Box, Badge } from "@chakra-ui/react";
import { FaFilter, FaRedo } from "react-icons/fa";
import OutlineButton from "../buttons/OutlineButton";
import FormCard from "../cards/FormCard";
import Text from "../typography/Text";
import { colors, shadows } from "../../../styles/common/colors";
import { spacing, radius } from "../../../styles/common/spacing";

export default function FilterSection({ activeFilterCount, onReset, action, children, mb = 0 }) {
  return (
    <FormCard as="section" aria-label="Search and filters"
      sx={{
        p: { base: spacing.md, sm: spacing.lg },
        mb,
        bg: `linear-gradient(145deg, ${colors.glassStrong}, ${colors.glass})`,
        borderColor: colors.glassBorderStrong,
        boxShadow: shadows.glass,
        overflow: "hidden",
      }}
    >
      <Flex
        align={{ base: "flex-start", sm: "center" }}
        justify="space-between"
        wrap="wrap"
        gap={spacing.md}
        mb={spacing.md}
        direction={{ base: "column", sm: "row" }}
      >
        <Flex align="center" gap={spacing.md} minW="0">
          <Flex
            align="center"
            justify="center"
            flexShrink={0}
            boxSize="42px"
            borderRadius={radius.lg}
            bg={colors.primaryBg}
            color={colors.primaryDark}
            boxShadow="inset 0 1px 0 rgba(255,255,255,.9)"
          >
            <FaFilter />
          </Flex>

          <Box minW="0">
            <Flex align="center" gap={spacing.sm} wrap="wrap">
              <Text fontSize="md" fontWeight="700" color={colors.textPrimary}>
                Search & Filters
              </Text>
              {activeFilterCount > 0 && (
                <Badge
                  borderRadius="full"
                  px={2}
                  py={0.5}
                  bg={colors.primaryBg}
                  color={colors.primaryDark}
                  textTransform="none"
                  fontSize="xs"
                >
                  {activeFilterCount} active
                </Badge>
              )}
            </Flex>
          </Box>
        </Flex>

        <Flex
          gap={spacing.sm}
          align="center"
          wrap="wrap"
          maxW="100%"
          w={{ base: "100%", sm: "auto" }}
          sx={{
            "& > button": {
              width: { base: "100%", sm: "auto" },
              h: "40px",
              px: spacing.lg,
              fontSize: "13px",
              fontWeight: 600,
              borderRadius: radius.lg,
            },
          }}
        >
          <OutlineButton
            leftIcon={<FaRedo />}
            onClick={onReset}
          >
            Reset Filters
          </OutlineButton>
          {action}
        </Flex>
      </Flex>

      <Box
        h="1px"
        mb={spacing.md}
        bg={`linear-gradient(90deg, ${colors.primary}35, ${colors.glassBorder}, transparent)`}
      />

      {children}
    </FormCard>
  );
}
