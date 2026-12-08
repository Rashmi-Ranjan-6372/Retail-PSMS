
import api from "../../api/api";
import { ENDPOINTS } from "../../api/endpoints";

// =====================================================
// GET ALL RETAILERS
// =====================================================

export const getRetailers = () => {
    return api.get(ENDPOINTS.RETAILERS_LIST);
};

// =====================================================
// FILTER RETAILERS
// =====================================================

export const filterRetailers = (params = {}) => {
    return api.get(ENDPOINTS.RETAILERS_FILTER, {
        params,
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

export const deleteRetailer = (id) => {
    return api.delete(ENDPOINTS.HARD_DELETE_RETAILER(id));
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
    return api.get("/subscriptions/plans/");
};
