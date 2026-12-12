import { DataTable } from "../../../../components/common";

const columns = ["User", "Retailer", "Failed attempts", "Locked until"].map(Header => ({
  Header, accessor: Header, sortable: false,
}));

export default function LockedAccounts() {
  return <DataTable columns={columns} data={[]} emptyMessage="Account lock records are unavailable." />;
}
