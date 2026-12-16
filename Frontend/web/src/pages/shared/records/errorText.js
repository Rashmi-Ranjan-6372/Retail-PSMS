export function errorText(error) {
  const data = error.response?.data;
  if (!data || typeof data !== "object") return "Could not complete the request. Please try again.";
  const errors = data.errors || data.detail || data.message || data.error || data;
  if (typeof errors === "string") return errors;
  return Object.entries(errors).map(([field, message]) =>
    (field === "non_field_errors" ? "" : field.replaceAll("_", " ") + " — ") +
    (Array.isArray(message) ? message.join(" ") : String(message)),
  ).join(" ");
}
