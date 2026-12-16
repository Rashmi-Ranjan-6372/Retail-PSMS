
import api from "../../../../api/api";
import { ENDPOINTS } from "../../../../api/endpoints";

export const getRetailerBranches = () =>
    api.get(ENDPOINTS.BRANCHES_FILTER, { params: { status: "all" } });
export const getRetailerStockBatches = () => api.get(ENDPOINTS.STOCK_BATCHES);
export const getRetailerUsers = (retailerId) =>
    api.get(ENDPOINTS.USERS_FILTER, { params: { retailer_id: retailerId } });

// =====================================================
// GET ALL RETAILERS
// =====================================================

export const getRetailers = (signal) => {
    return api.get(ENDPOINTS.RETAILERS_LIST, { signal });
};

export const getRetailerRegistration = () => api.get(ENDPOINTS.RETAILERS_FILTER);

// =====================================================
// FILTER RETAILERS
// =====================================================

export const filterRetailers = (params = {}, signal) => {
    return api.get(ENDPOINTS.RETAILERS_FILTER, {
        params,
        signal,
    });
};

// =====================================================
// CREATE RETAILER
// =====================================================

export const createRetailer = (data) => {
    return api.post(ENDPOINTS.CREATE_RETAILER, data);
};

// =====================================================
// UPDATE RETAILER
// =====================================================

export const updateRetailer = (id, data) => {
    return api.patch(ENDPOINTS.UPDATE_RETAILER(id), data);
};

// =====================================================
// DEACTIVATE RETAILER
// =====================================================

export const deactivateRetailer = (id) => {
    return api.patch(ENDPOINTS.DEACTIVATE_RETAILER(id));
};

// =====================================================
// REACTIVATE RETAILER
// =====================================================

export const reactivateRetailer = (id) => {
    return api.patch(ENDPOINTS.REACTIVATE_RETAILER(id));
};

// =====================================================
// PERMANENTLY DELETE RETAILER
// =====================================================

export const deleteRetailer = (id, confirmationName, purgeLinkedRecords) => {
    return api.delete(ENDPOINTS.HARD_DELETE_RETAILER(id), {
        data: { confirmation_name: confirmationName, purge_linked_records: purgeLinkedRecords },
    });
};

// =====================================================
// ASSIGN SUBSCRIPTION
// =====================================================

export const assignSubscription = (data) => {
    return api.post(ENDPOINTS.ASSIGN_SUBSCRIPTION, data);
};

// =====================================================
// GET SUBSCRIPTION PLANS
// =====================================================

export const getSubscriptionPlans = () => {
    return api.get(ENDPOINTS.SUBSCRIPTION_PLANS);
};
