export const retail = {
  summary: ["Business health", "Month to date. Each measure contributes up to 25 points: stocked product share, positive net sales, sales above expenses and customer dues within 25% of sales. Stock and dues are current."],
  daily: ["Daily business summary", "Net sales after returns, expenses and invoices for the selected day. Stock coverage and customer dues are current."],
  heatmap: ["Sales heatmap", "Completed invoices by weekday and hour over the last 28 days, in store time."],
  leakage: ["Profit leakage", "Month-to-date discounts, returned sales and stock losses. Returns are shown at invoice value. These amounts overlap with net sales and should not be added together."],
  runway: ["Stock runway", "Available units divided by average daily units issued on completed bills over 30 days. A dash means no recent sales."],
  expiry: ["Expiry loss prevention", "Available batches expiring within 90 days. Confirm demand, transport time and supplier terms before acting."],
  returns: ["Supplier return planner", "Review unexpired supplier batches with 90 days or less left. Confirm eligibility with the supplier before recording a return."],
  dead: ["Dead stock recovery", "Batches held at least 90 days with no product sales in the same stock unit during that period."],
  recall: ["Batch recall lookup", "Enter an exact batch number to trace original sales. Stock repeats per invoice. Verify the product before acting. This lookup does not block sales."],
  lost: ["Lost sales", "Record unfilled demand without posting a sale or changing stock."],
  suppliers: ["Supplier scorecard", "Latest comparable prices above the lowest cost, completed return value, and received share of placed orders. Delayed counts received or open orders taking over 7 days."],
};

export const owner = {
  comparison: ["Branch comparison", "Month-to-date performance across active branches. Net profit uses recorded costs, stock losses and operating expenses."],
  goals: ["Monthly goals", "Compare this month's net sales and profit with branch targets. Missing costs leave profit unavailable."],
  transfers: ["Transfer before buying", "For low-stock products, check the largest surplus above another branch's minimum. Confirm batch, expiry and current stock before transferring."],
};

export const platformReports = {
  retailers: ["Retailer health", "Subscription status and successful logins in the last 30 days compared with the preceding 30 days."],
  decline: ["Declining usage", "Retailers with fewer successful logins than the previous 30 days. This is a review list, not a cancellation forecast."],
  onboarding: ["Retailer onboarding", "Check owner, branch, subscription, product, stock and first completed sale."],
  api: ["API performance", "Most recent 500 routed requests on this web worker. Samples reset on restart."],
  jobs: ["Scheduled jobs", "Last Celery task completion. Late means more than twice the scheduled interval has passed."],
  backups: ["Backup status", "Latest 30 platform backup records. File sizes are in bytes."],
};
