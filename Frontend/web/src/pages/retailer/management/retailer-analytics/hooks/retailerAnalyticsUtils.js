export const getResponseRows = (response) => {
  const payload = response?.data;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
};

export const formatAnalyticsDate = (value) => {
  if (!value) return "Date unavailable";
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
};

export const getRegistrationTrend = (retailers, period) => {
  const now = new Date();
  const bucketCount = period === "30" ? 4 : period === "90" ? 3 : period === "180" ? 6 : 12;
  const buckets = Array.from({ length: bucketCount }, (_, index) => {
    if (period === "30") {
      const start = new Date(now);
      start.setDate(now.getDate() - (bucketCount - index) * 7 + 1);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(start.getDate() + 7);
      return { start, end, label: `Week ${index + 1}`, value: 0 };
    }
    const start = new Date(
      now.getFullYear(),
      now.getMonth() - (bucketCount - index - 1),
      1,
    );
    const end = new Date(
      now.getFullYear(),
      now.getMonth() - (bucketCount - index - 2),
      1,
    );
    return {
      start,
      end,
      label: start.toLocaleDateString(undefined, { month: "short" }),
      value: 0,
    };
  });

  retailers.forEach((retailer) => {
    if (!retailer.created_at) return;
    const registeredAt = new Date(retailer.created_at);
    if (Number.isNaN(registeredAt.getTime())) return;
    const bucket = buckets.find(
      ({ start, end }) => registeredAt >= start && registeredAt < end,
    );
    if (bucket) bucket.value += 1;
  });
  return buckets;
};
