import {
  Box,
  Flex,
  Grid,
  HStack,
  Icon,
  IconButton,
  Tooltip,
} from "@chakra-ui/react";
import { CopyIcon } from "@chakra-ui/icons";
import {
  FaBuilding,
  FaCalendarAlt,
  FaEnvelope,
  FaPhoneAlt,
  FaStore,
  FaUserTie,
} from "react-icons/fa";
import { InsightCard, StatusBadge, Text } from "../../../../../components/common";
import { colors } from "../../../../../styles/common/colors";

const formatDate = (value) => {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
};

const InformationItem = ({ icon, label, value, onCopy }) => (
  <HStack align="start" spacing={2} py={1} minW="0">
    <Flex
      boxSize={7}
      flexShrink={0}
      align="center"
      justify="center"
      borderRadius="md"
      color={colors.primary}
      bg={colors.primaryBg}
    >
      <Icon as={icon} boxSize={3.5} />
    </Flex>
    <Box minW="0">
      <Text variant="small" color={colors.textSecondary} fontSize="xs" fontWeight="600">
        {label}
      </Text>
      <HStack mt={0.5} spacing={1} minW="0">
        <Text fontWeight="700" color={colors.textPrimary} fontSize="sm" wordBreak="break-word">
          {value || "Not available"}
        </Text>
        {onCopy && value && (
          <Tooltip label="Copy email" hasArrow>
            <IconButton
              icon={<CopyIcon />}
              aria-label="Copy retailer email"
              size="xs"
              variant="ghost"
              color={colors.primary}
              minW="6"
              h="6"
              onClick={onCopy}
            />
          </Tooltip>
        )}
      </HStack>
    </Box>
  </HStack>
);

const RetailerInformationCard = ({ retailer, onCopyEmail }) => (
  <InsightCard
    accentColor={colors.violetAccent}
    accentTint={colors.violetTint}
    mb={5}
    sx={{ p: { base: 4, md: 6 } }}
  >
    <Flex justify="space-between" align="center" gap={3} wrap="wrap" mb={4}>
      <Box>
        <Text fontSize="lg" fontWeight="800" color={colors.textPrimary}>
          Retailer information
        </Text>
        <Text mt={1} variant="small" color={colors.textSecondary}>
          Business contact and subscription details.
        </Text>
      </Box>
      <HStack spacing={4} wrap="wrap">
        <HStack spacing={2}>
          <Text variant="small" fontWeight="600" color={colors.textSecondary}>
            Account status
          </Text>
          <StatusBadge status={retailer.is_active ? "active" : "inactive"}>
            {retailer.is_active ? "Active" : "Inactive"}
          </StatusBadge>
        </HStack>
        <HStack spacing={2}>
          <Text variant="small" fontWeight="600" color={colors.textSecondary}>
            Subscription status
          </Text>
          <StatusBadge
            status={String(retailer.subscription_status || "info").toLowerCase()}
          >
            {retailer.subscription_status || "No subscription"}
          </StatusBadge>
        </HStack>
      </HStack>
    </Flex>
    <Grid
      templateColumns={{ base: "1fr", sm: "repeat(2, 1fr)", xl: "repeat(4, 1fr)" }}
      columnGap={5}
      rowGap={2}
    >
      <InformationItem icon={FaStore} label="Retailer name" value={retailer.name} />
      <InformationItem icon={FaCalendarAlt} label="Registered date" value={formatDate(retailer.created_at)} />
      <InformationItem icon={FaUserTie} label="Owner" value={retailer.owner_name} />
      <InformationItem icon={FaEnvelope} label="Email address" value={retailer.email} onCopy={onCopyEmail} />
      <InformationItem icon={FaPhoneAlt} label="Phone number" value={retailer.mobile} />
      <InformationItem icon={FaStore} label="GST number" value={retailer.gst_number} />
      <InformationItem icon={FaStore} label="License number" value={retailer.license_number} />
      <InformationItem icon={FaBuilding} label="Business address" value={retailer.address} />
      <InformationItem icon={FaStore} label="Subscription plan" value={retailer.plan_name || retailer.subscription_plan || "No plan"} />
      <InformationItem icon={FaCalendarAlt} label="Plan type" value={retailer.plan_type} />
      <InformationItem icon={FaCalendarAlt} label="Subscription starts" value={retailer.start_date} />
      <InformationItem icon={FaCalendarAlt} label="Subscription expires" value={retailer.expiry_date} />
    </Grid>
  </InsightCard>
);

export default RetailerInformationCard;
