import { RefreshButton } from "../../../components/common/buttons/UtilityButtons";
import {
  Alert,
  AlertIcon,
  Box,
  Button,
  IconButton,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Portal,
  SimpleGrid,
  Spinner,
  Stack,
  Text,
} from "@chakra-ui/react";
import { Link } from "react-router-dom";
import { FaEllipsisV } from "react-icons/fa";
import { PageHeader, PageNavigation } from "../../../components/common";
import FormCard from "../../../components/common/cards/FormCard";
import navbarStyles from "../../../styles/components/layout/navbar";
import { tableActionButton } from "../../../styles/components/buttons/iconButton";
import { colors } from "../../../styles/common/colors";

export function BackupHeader({
  title,
  subtitle,
  fallback,
  historyPath,
  onRefresh,
  loading,
  error,
}) {
  return (
    <>
      <PageNavigation fallback={fallback} />
      <PageHeader title={title} subtitle={subtitle} mb={historyPath ? 3 : 5}>
        {historyPath && (
          <Button as={Link} to={historyPath} size="sm" variant="outline">
            Backup history
          </Button>
        )}
        {onRefresh && (
          <RefreshButton onClick={onRefresh} loading={loading} />
        )}
      </PageHeader>
      {error && (
        <Alert status="error" borderRadius="md" mb={4}>
          <AlertIcon />
          {error}
        </Alert>
      )}
    </>
  );
}

export function BackupGrid({ children }) {
  return (
    <SimpleGrid
      columns={{ base: 1, md: 2 }}
      spacing={{ base: 3, md: 4 }}
      alignItems="stretch"
    >
      {children}
    </SimpleGrid>
  );
}

export function BackupForm({
  title,
  description,
  error,
  onSubmit,
  loading,
  disabled,
  action,
  children,
}) {
  return (
    <FormCard sx={{ w: "100%", h: "100%", p: { base: 3, md: 4 } }}>
      <Stack
        as="form"
        spacing={3}
        onSubmit={(event) => {
          event.preventDefault();
          if (!disabled && !loading) onSubmit(event);
        }}
      >
        <Box>
          <Text fontSize="lg" fontWeight="700">
            {title}
          </Text>
          <Text fontSize="sm" color={colors.textSecondary}>
            {description}
          </Text>
        </Box>
        {error && (
          <Alert status="error" borderRadius="md">
            <AlertIcon />
            {error}
          </Alert>
        )}
        {children}
        <Button
          type="submit"
          colorScheme="teal"
          alignSelf="start"
          isLoading={loading}
          isDisabled={disabled}
        >
          {action}
        </Button>
      </Stack>
    </FormCard>
  );
}

export function RestorePanel({
  warning,
  selected,
  loading,
  restoring,
  onConfirm,
  children,
}) {
  return (
    <>
      <FormCard sx={{ mb: 5, w: "100%", p: { base: 5, md: 7 } }}>
        <Stack spacing={4}>
          <Alert status="warning" borderRadius="md">
            <AlertIcon />
            {warning}
          </Alert>
          {children}
          <Button
            colorScheme="red"
            alignSelf="start"
            isDisabled={!selected || loading}
            isLoading={restoring}
            onClick={onConfirm}
          >
            Restore selected backup
          </Button>
          {loading && <Spinner alignSelf="start" size="sm" color="teal.500" />}
        </Stack>
      </FormCard>
      <Text mb={3} fontWeight="700">
        Available restore points
      </Text>
    </>
  );
}

export function BackupActions({ name, actions }) {
  return (
    <Menu placement="bottom-end">
      <MenuButton
        as={IconButton}
        icon={<FaEllipsisV />}
        aria-label={`Actions for ${name}`}
        sx={{ ...tableActionButton, color: colors.textSecondary }}
      />
      <Portal>
        <MenuList
          sx={{ ...navbarStyles.menuList, minW: "170px", p: 2 }}
          zIndex="dropdown"
        >
          {actions.map(({ label, icon, disabled, onClick }) => (
            <MenuItem
              key={label}
              icon={icon}
              sx={navbarStyles.menuItem}
              isDisabled={disabled}
              onClick={onClick}
            >
              {label}
            </MenuItem>
          ))}
        </MenuList>
      </Portal>
    </Menu>
  );
}
