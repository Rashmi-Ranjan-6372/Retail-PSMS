import RecordFilters from "../../../../shared/records/RecordFilters";

export default function RetailerFilters({ filters, ...actions }) {
  return <RecordFilters {...actions} filters={filters} title="Retailers" createLabel="Create Retailer"
    placeholder="Search by retailer, owner, email or mobile..."
    extraCount={Number(Boolean(filters.plan_id)) + Number(Boolean(filters.subscription_status))} />;
}
