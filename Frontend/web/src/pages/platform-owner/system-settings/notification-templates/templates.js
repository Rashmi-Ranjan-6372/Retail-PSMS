export const templates = [
  ["registration", "Retailer registration", "Welcome to Retail PSMS", "Your retailer account is ready. Sign in to review your profile and add your branches."],
  ["activation", "Subscription activation", "Your subscription is active", "Your subscription has been activated. You can review the plan and renewal date in your account."],
  ["expiry", "Subscription reminder", "Your subscription expires soon", "Please check your subscription expiry date and renew before it expires to keep your access active."],
  ["payment", "Payment confirmation", "Payment received", "Thank you for your payment. You can review the details in your payment history."],
  ["reset", "Password reset", "Password reset requested", "Use the password reset instructions sent to your registered email. If you did not request a reset, contact support."],
  ["support", "Support ticket update", "Your support ticket has an update", "Please open your support ticket to read the latest response."],
  ["maintenance", "Scheduled maintenance", "Scheduled platform maintenance", "We will perform scheduled maintenance. Please save your work before the maintenance window. We will share the start and end times separately."],
].map(([key, name, subject, body]) => ({ key, name, subject, body }));
