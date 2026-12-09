
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
    getRetailers,
    filterRetailers,
} from "../../../../services/platform-owner/retailerAPI";

// =====================================================
// NORMALIZE RETAILER DATA
// =====================================================

const normalizeRetailer = (retailer) => ({
    ...retailer,

    // Common subscription plan field
    plan_name:
        retailer.plan_name ??
        retailer.subscription_plan ??
        "No Plan",

    // Common subscription status field
    subscription_status:
        retailer.subscription_status ??
        "No Subscription",

    // Fields available from the main list endpoint
    current_users: retailer.current_users ?? 0,
    current_branches: retailer.current_branches ?? 0,

    max_users: retailer.max_users ?? 0,
    max_branches: retailer.max_branches ?? 0,
});

// =====================================================
// ERROR MESSAGE
// =====================================================

const getErrorMessage = (error) => {
    return (
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        "Unable to load retailers. Please try again."
    );
};

// =====================================================
// USE RETAILERS HOOK
// =====================================================

const useRetailers = () => {
    const requestSequence = useRef(0);
    const [retailers, setRetailers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const [filters, setFilters] = useState({
        search: "",
        is_active: "",
        plan_id: "",
        subscription_status: "",
    });

    // ===================================================
    // FETCH RETAILERS
    // ===================================================

    const fetchRetailers = useCallback(
        async (customFilters = filters, showLoader = true) => {
            const requestId = ++requestSequence.current;
            try {
                setError("");

                if (showLoader) {
                    setLoading(true);
                } else {
                    setRefreshing(true);
                }

                const params = {};

                if (customFilters.search?.trim()) {
                    params.search = customFilters.search.trim();
                }

                if (customFilters.is_active !== "") {
                    params.is_active = customFilters.is_active;
                }

                if (customFilters.plan_id) {
                    params.plan_id = customFilters.plan_id;
                }

                if (customFilters.subscription_status) {
                    params.subscription_status =
                        customFilters.subscription_status;
                }

                const hasFilters = Object.keys(params).length > 0;

                const response = hasFilters
                    ? await filterRetailers(params)
                    : await getRetailers();

                if (requestId !== requestSequence.current) return;

                const responseData = response?.data?.data;

                if (!Array.isArray(responseData)) {
                    throw new Error("Invalid retailer response from server.");
                }

                setRetailers(responseData.map(normalizeRetailer));
            } catch (err) {
                if (requestId !== requestSequence.current) return;
                setError(getErrorMessage(err));
                setRetailers([]);
            } finally {
                if (requestId === requestSequence.current) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        },
        [filters]
    );

    // ===================================================
    // UPDATE FILTERS
    // ===================================================

    const updateFilters = useCallback((newFilters) => {
        setFilters((previous) => ({
            ...previous,
            ...newFilters,
        }));
    }, []);

    // ===================================================
    // RESET FILTERS
    // ===================================================

    const resetFilters = useCallback(() => {
        setFilters({
            search: "",
            is_active: "",
            plan_id: "",
            subscription_status: "",
        });
    }, []);

    // ===================================================
    // INITIAL FETCH AND FILTER FETCH
    // ===================================================

    useEffect(() => {
        const timer = window.setTimeout(() => fetchRetailers(filters), 350);
        return () => window.clearTimeout(timer);
    }, [filters, fetchRetailers]);

    // ===================================================
    // RETAILER STATISTICS
    // ===================================================

    const stats = useMemo(() => {
        const total = retailers.length;

        const active = retailers.filter(
            (retailer) => retailer.is_active
        ).length;

        const inactive = retailers.filter(
            (retailer) => !retailer.is_active
        ).length;

        const expired = retailers.filter(
            (retailer) =>
                retailer.subscription_status?.toLowerCase() === "expired"
        ).length;

        return {
            total,
            active,
            inactive,
            expired,
        };
    }, [retailers]);

    // ===================================================
    // RETURN
    // ===================================================

    return {
        retailers,
        loading,
        refreshing,
        error,

        filters,
        stats,

        setFilters: updateFilters,
        resetFilters,

        fetchRetailers,
        refreshRetailers: () => fetchRetailers(filters, false),
    };
};

export default useRetailers;
