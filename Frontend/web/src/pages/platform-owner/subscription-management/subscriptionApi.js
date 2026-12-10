import api from "../../../api/api";

const unwrapList = (response) => {
  const payload = response.data?.data ?? response.data;
  return Array.isArray(payload) ? payload : payload?.results ?? [];
};

export const getSubscriptionPlans = async () =>
  unwrapList(await api.get("/subscriptions/plans/"));

export const createSubscriptionPlan = (payload) =>
  api.post("/subscriptions/plans/", payload);

export const updateSubscriptionPlan = (id, payload) =>
  api.patch(`/subscriptions/plans/${id}/`, payload);

export const deleteSubscriptionPlan = (id) =>
  api.delete(`/subscriptions/plans/${id}/`);

export const getRetailerSubscriptions = async () =>
  unwrapList(await api.get("/subscriptions/retailer-subscriptions/"));

export const updateRetailerSubscription = (id, payload) =>
  api.patch(`/subscriptions/retailer-subscriptions/${id}/`, payload);

export const suspendRetailerSubscription = (id) =>
  api.delete(`/subscriptions/retailer-subscriptions/${id}/`);

export const getSubscriptionPayments = async () =>
  unwrapList(await api.get("/subscriptions/payments/"));
