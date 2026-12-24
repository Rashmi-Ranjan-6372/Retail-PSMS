import {
  Alert,
  AlertIcon,
  Badge,
  Box,
  Button,
  Flex,
  Heading,
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import { Link } from "react-router-dom";
import FormCard from "../../../components/common/cards/FormCard";

export default function SettingsPanel({
  title,
  result,
  status,
  action,
  fields = [],
  emptyMessage,
  warning,
}) {
  return (
    <FormCard
      sx={{ display: "flex", flexDirection: "column", p: { base: 3, md: 4 } }}
    >
      <Flex align="center" justify="space-between" wrap="wrap" gap={2} mb={3}>
        <Heading as="h2" size="sm">
          {title}
        </Heading>
        {status && <Badge colorScheme={status.color}>{status.label}</Badge>}
      </Flex>
      {!result && (
        <Spinner size="sm" aria-label={`Loading ${title.toLowerCase()}`} />
      )}
      {result?.failed && (
        <Text role="alert" fontSize="sm">
          Could not load {title.toLowerCase()}.
        </Text>
      )}
      {result && !result.failed && !result.data && (
        <Text fontSize="sm">{emptyMessage}</Text>
      )}
      {result?.data && fields.length > 0 && (
        <Stack as="dl" spacing={0} m={0} fontSize="sm">
          {fields.map(([label, value]) => (
            <Box key={label} py={2} borderTopWidth="1px">
              <Text as="dt" fontSize="xs" color="var(--app-text-secondary)">
                {label}
              </Text>
              <Text as="dd" m={0} fontWeight="medium" overflowWrap="anywhere">
                {value}
              </Text>
            </Box>
          ))}
        </Stack>
      )}
      {warning && (
        <Alert status="warning" px={2} py={2} fontSize="sm" borderRadius="md">
          <AlertIcon />
          {warning}
        </Alert>
      )}
      {action && (
        <Flex mt="auto" pt={3}>
          <Button as={Link} to={action.path} size="sm" variant="outline">
            {action.label}
          </Button>
        </Flex>
      )}
    </FormCard>
  );
}
