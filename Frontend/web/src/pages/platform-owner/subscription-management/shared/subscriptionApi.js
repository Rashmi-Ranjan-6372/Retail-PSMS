import { readCollection } from "../../../../api/collection.js";
import api from "../../../../api/api";
import { ENDPOINTS } from "../../../../api/endpoints";

export const getSubscriptionPlans = async () =>
  readCollection(api, ENDPOINTS.SUBSCRIPTION_PLANS);

export const createSubscriptionPlan = (payload) =>
  api.post(ENDPOINTS.SUBSCRIPTION_PLANS, payload);

export const updateSubscriptionPlan = (id, payload) =>
  api.patch(ENDPOINTS.SUBSCRIPTION_PLAN(id), payload);

export const deleteSubscriptionPlan = (id) =>
  api.delete(ENDPOINTS.SUBSCRIPTION_PLAN(id));

export const getRetailerSubscriptions = async () =>
  readCollection(api, ENDPOINTS.RETAILER_SUBSCRIPTIONS);

export const updateRetailerSubscription = (id, payload) =>
  api.patch(ENDPOINTS.RETAILER_SUBSCRIPTION(id), payload);

export const suspendRetailerSubscription = (id) =>
  api.delete(ENDPOINTS.RETAILER_SUBSCRIPTION(id));

export const getSubscriptionPayments = async () =>
  readCollection(api, ENDPOINTS.SUBSCRIPTION_PAYMENTS);
