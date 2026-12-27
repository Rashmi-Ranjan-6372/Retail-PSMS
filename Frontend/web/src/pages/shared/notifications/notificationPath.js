import { ROLES } from "../../../config/roles";

const platformPaths = {
  new_retailer: "/retailers",
  subscription_created: "/subscriptions/retailers",
  subscription_expiring: "/subscriptions/retailers",
  subscription_expired: "/subscriptions/retailers",
  payment_received: "/reports/revenue",
  payment_failed: "/reports/revenue",
  backup_completed: "/backups/history",
  backup_failed: "/backups/history",
};

const retailerPaths = {
  subscription_created: "/subscriptions/mine",
  subscription_expiring: "/subscriptions/mine",
  subscription_expired: "/subscriptions/mine",
  low_stock: "/inventory/overview",
  expiry_soon: "/inventory/expiry-damages",
  expired_product: "/inventory/expiry-damages?tab=expired",
  sale_completed: "/sales",
  purchase_received: "/purchases",
  stock_transfer_received: "/inventory/transfers",
};

const ownerPaths = {
  expense_request: "/expenses/approvals",
  staff_added: "/users",
  backup_completed: "/settings/backup/history",
  backup_failed: "/settings/backup/history",
};

export function notificationPath({ notification_type: type, title }, role) {
  const platform = role === ROLES.PLATFORM_OWNER;
  if (!platform && role !== ROLES.ADMIN && role !== ROLES.SUPER_ADMIN) return null;

  // These existing alerts share the general type and have no destination field.
  if (type === "general" && title.startsWith("Subscription pause · ")) {
    return platform ? "/subscriptions/requests" : "/subscriptions/mine";
  }
  if (platform) return platformPaths[type] ?? null;
  if (type === "general" && title.startsWith("Supplier payment ")) return "/purchase-payments";
  if (role === ROLES.SUPER_ADMIN && ownerPaths[type]) return ownerPaths[type];
  return retailerPaths[type] ?? null;
}
