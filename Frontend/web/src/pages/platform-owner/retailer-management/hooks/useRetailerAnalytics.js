import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getRetailerRegistration,
  getRetailers,
} from "../../../../services/platform-owner/retailerAPI";
import { colors } from "../../../../styles/common/colors";
import { getResponseRows, getRegistrationTrend } from "./retailerAnalyticsUtils";

const useRetailerAnalytics = () => {
  const [retailers, setRetailers] = useState([]);
  const [period, setPeriod] = useState("180");
  const [planFilter, setPlanFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [listResponse, registrationResponse] = await Promise.all([
        getRetailers(),
        getRetailerRegistration(),
      ]);
      const registrations = new Map(
        getResponseRows(registrationResponse).map((item) => [
          String(item.id),
          item,
        ]),
      );
      const retailerRows = getResponseRows(listResponse).map((item) => {
        const registration = registrations.get(String(item.id));
        return {
          ...item,
          ...registration,
          plan_name: item.plan_name || registration?.subscription_plan || "No Plan",
          subscription_status:
            item.subscription_status ||
            registration?.subscription_status ||
            "No Subscription",
        };
      });
      setRetailers(retailerRows);
    } catch (loadError) {
      setError(
        loadError?.response?.data?.message ||
          loadError?.message ||
          "Unable to load retailer analytics.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => loadAnalytics(), 0);
    return () => window.clearTimeout(timer);
  }, [loadAnalytics]);

  const plans = useMemo(
    () =>
      [...new Set(retailers.map((item) => item.plan_name).filter(Boolean))].sort(),
    [retailers],
  );
  const filteredRetailers = useMemo(
    () =>
      planFilter === "all"
        ? retailers
        : retailers.filter((item) => item.plan_name === planFilter),
    [retailers, planFilter],
  );
  const stats = useMemo(
    () => ({
      retailers: filteredRetailers.length,
      active: filteredRetailers.filter((item) => item.is_active).length,
      users: filteredRetailers.reduce(
        (sum, item) => sum + Number(item.current_users || 0),
        0,
      ),
      branches: filteredRetailers.reduce(
        (sum, item) => sum + Number(item.current_branches || 0),
        0,
      ),
    }),
    [filteredRetailers],
  );
  const registrationTrend = useMemo(
    () => getRegistrationTrend(filteredRetailers, period),
    [filteredRetailers, period],
  );
  const planDistribution = useMemo(() => {
    const counts = new Map();
    retailers.forEach((retailer) => {
      const planName = retailer.plan_name || "No Plan";
      counts.set(planName, (counts.get(planName) || 0) + 1);
    });
    const palette = [
      colors.primary,
      colors.secondary,
      colors.roseAccent,
      colors.warning,
      colors.violetAccent,
      colors.success,
    ];
    return [...counts.entries()].map(([label, value], index) => ({
      label,
      value,
      color: palette[index % palette.length],
    }));
  }, [retailers]);
  const accountHealth = useMemo(
    () => [
      {
        label: "Active",
        value: filteredRetailers.filter((item) => item.is_active).length,
      },
      {
        label: "Inactive",
        value: filteredRetailers.filter((item) => !item.is_active).length,
      },
      {
        label: "Expired plan",
        value: filteredRetailers.filter(
          (item) => String(item.subscription_status).toLowerCase() === "expired",
        ).length,
      },
      {
        label: "No plan",
        value: filteredRetailers.filter(
          (item) => !item.plan_name || item.plan_name === "No Plan",
        ).length,
      },
    ],
    [filteredRetailers],
  );

  const recentRegistrations = useMemo(
    () =>
      [...filteredRetailers]
        .filter((retailer) => retailer.created_at)
        .sort(
          (left, right) =>
            new Date(right.created_at) - new Date(left.created_at),
        )
        .slice(0, 5),
    [filteredRetailers],
  );
  const expiringSoon = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const cutoff = new Date(today);
    cutoff.setDate(cutoff.getDate() + 30);
    return [...filteredRetailers]
      .filter((retailer) => {
        if (!retailer.expiry_date) return false;
        const expiry = new Date(`${retailer.expiry_date}T00:00:00`);
        return expiry >= today && expiry <= cutoff;
      })
      .sort(
        (left, right) =>
          new Date(left.expiry_date) - new Date(right.expiry_date),
      )
      .slice(0, 5);
  }, [filteredRetailers]);
  const activeRetailers = useMemo(
    () => filteredRetailers.filter((retailer) => retailer.is_active).slice(0, 5),
    [filteredRetailers],
  );
  const inactiveRetailers = useMemo(
    () => filteredRetailers.filter((retailer) => !retailer.is_active).slice(0, 5),
    [filteredRetailers],
  );
  const mostUsedRetailers = useMemo(
    () =>
      [...filteredRetailers]
        .sort(
          (left, right) =>
            Number(right.current_users || 0) - Number(left.current_users || 0),
        )
        .filter((retailer) => Number(retailer.current_users || 0) > 0)
        .slice(0, 5),
    [filteredRetailers],
  );

  return {
    retailers,
    filteredRetailers,
    plans,
    period,
    setPeriod,
    planFilter,
    setPlanFilter,
    loading,
    error,
    loadAnalytics,
    stats,
    registrationTrend,
    planDistribution,
    accountHealth,
    recentRegistrations,
    expiringSoon,
    activeRetailers,
    inactiveRetailers,
    mostUsedRetailers,
  };
};

export default useRetailerAnalytics;
