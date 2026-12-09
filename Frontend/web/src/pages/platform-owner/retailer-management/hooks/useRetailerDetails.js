import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getRetailerBranches,
  getRetailerRegistration,
  getRetailerStockBatches,
  getRetailerUsers,
  getRetailers,
} from "../../../../services/platform-owner/retailerAPI";

const getResponseRows = (response) => {
  const payload = response?.data;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
};

const getErrorMessage = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Unable to load retailer details.";

const useRetailerDetails = (retailerId) => {
  const [retailer, setRetailer] = useState(null);
  const [branches, setBranches] = useState([]);
  const [batches, setBatches] = useState([]);
  const [users, setUsers] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [
        retailerResponse,
        registrationResponse,
        branchResponse,
        stockResponse,
        userResponse,
      ] = await Promise.allSettled([
        getRetailers(),
        getRetailerRegistration(),
        getRetailerBranches(),
        getRetailerStockBatches(),
        getRetailerUsers(retailerId),
      ]);

      if (retailerResponse.status !== "fulfilled") {
        throw retailerResponse.reason;
      }

      const retailerRows = getResponseRows(retailerResponse.value);
      const foundRetailer = retailerRows.find(
        (item) => String(item.id) === String(retailerId),
      );
      if (!foundRetailer) throw new Error("Retailer details could not be found.");

      const registration =
        registrationResponse.status === "fulfilled"
          ? getResponseRows(registrationResponse.value).find(
              (item) => String(item.id) === String(retailerId),
            )
          : null;

      setRetailer({
        ...foundRetailer,
        created_at: foundRetailer.created_at || registration?.created_at,
      });
      setBranches(
        branchResponse.status === "fulfilled"
          ? getResponseRows(branchResponse.value).filter(
              (item) => String(item.retailer) === String(retailerId),
            )
          : [],
      );
      setBatches(
        stockResponse.status === "fulfilled"
          ? getResponseRows(stockResponse.value).filter(
              (item) => String(item.retailer) === String(retailerId),
            )
          : [],
      );
      setUsers(
        userResponse.status === "fulfilled"
          ? getResponseRows(userResponse.value)
          : null,
      );
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [retailerId]);

  useEffect(() => {
    const timer = window.setTimeout(() => loadDetails(), 0);
    return () => window.clearTimeout(timer);
  }, [loadDetails]);

  const branchRows = useMemo(
    () => {
      const batchesByBranch = new Map();
      const usersByBranch = new Map();

      batches.forEach((batch) => {
        const key = String(batch.branch);
        const branchBatches = batchesByBranch.get(key) || [];
        branchBatches.push(batch);
        batchesByBranch.set(key, branchBatches);
      });
      (users || []).forEach((user) => {
        const key = String(user.branch);
        const branchUsers = usersByBranch.get(key) || [];
        branchUsers.push(user);
        usersByBranch.set(key, branchUsers);
      });

      return branches.map((branch) => {
        const branchBatches = batchesByBranch.get(String(branch.id)) || [];
        const branchUsers = users === null
          ? null
          : usersByBranch.get(String(branch.id)) || [];
        return {
          ...branch,
          userCount: branchUsers ? branchUsers.length : null,
          productCount: new Set(branchBatches.map((batch) => batch.product)).size,
          stockCount: branchBatches.reduce(
            (total, batch) =>
              total + Number(batch.available_qty ?? batch.quantity ?? 0),
            0,
          ),
        };
      });
    },
    [branches, batches, users],
  );

  const activeBranchCount = branches.filter(
    (branch) => branch.is_active && !branch.deleted_at,
  ).length;
  const availableStock = batches.reduce(
    (total, batch) =>
      total + Number(batch.available_qty ?? batch.quantity ?? 0),
    0,
  );

  return {
    retailer,
    branches,
    branchRows,
    users,
    loading,
    error,
    loadDetails,
    activeBranchCount,
    branchCount: branches.length,
    availableStock,
  };
};

export default useRetailerDetails;
