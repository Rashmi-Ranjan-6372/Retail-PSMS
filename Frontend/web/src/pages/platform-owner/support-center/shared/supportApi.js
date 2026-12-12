import api from "../../../../api/api";
import { ENDPOINTS } from "../../../../api/endpoints";
import { fileError } from "./tickets";

export async function loadTickets(signal) {
  const { data } = await api.get(ENDPOINTS.SUPPORT_TICKETS, { signal });
  if (!Array.isArray(data.data)) throw new Error("Invalid ticket list");
  return data.data;
}

export async function loadTicket(id, signal) {
  const { data } = await api.get(ENDPOINTS.SUPPORT_TICKET(id), { signal });
  if (!data.data) throw new Error("Missing ticket");
  return data.data;
}

export function changeStatus(id, status, remarks) {
  return api.patch(ENDPOINTS.SUPPORT_STATUS(id), { status, remarks: remarks.trim() });
}

export function sendReply(id, message, file) {
  if (!message.trim() || fileError(file)) throw new Error("Invalid reply");
  const body = new FormData();
  body.append("message", message.trim());
  if (file) body.append("attachment", file);
  return api.post(ENDPOINTS.SUPPORT_REPLY(id), body);
}
