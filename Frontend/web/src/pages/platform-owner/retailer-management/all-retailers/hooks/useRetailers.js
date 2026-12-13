
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
    getRetailers,
    filterRetailers,
} from "../../shared/retailerAPI";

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
    const activeRequest = useRef(null);
    const searchTimer = useRef(null);
    const previousSearch = useRef("");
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
            window.clearTimeout(searchTimer.current);
            activeRequest.current?.abort();
            const controller = new AbortController();
            activeRequest.current = controller;
            const { signal } = controller;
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
                    ? await filterRetailers(params, signal)
                    : await getRetailers(signal);

                if (signal.aborted) return;

                const responseData = response?.data?.data;

                if (!Array.isArray(responseData)) {
                    throw new Error("Invalid retailer response from server.");
                }

                setRetailers(responseData.map(normalizeRetailer));
            } catch (err) {
                if (signal.aborted) return;
                setError(getErrorMessage(err));
                setRetailers([]);
            } finally {
                if (!signal.aborted) {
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
        // Only pause for typing. Initial load, reset and status changes run immediately.
        const search = filters.search.trim();
        const delay = search && search !== previousSearch.current ? 200 : 0;
        previousSearch.current = search;
        searchTimer.current = window.setTimeout(() => fetchRetailers(filters), delay);
        return () => {
            window.clearTimeout(searchTimer.current);
            activeRequest.current?.abort();
        };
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
