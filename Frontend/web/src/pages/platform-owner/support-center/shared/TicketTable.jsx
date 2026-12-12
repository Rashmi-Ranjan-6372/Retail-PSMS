import { useState } from "react";
import { DataTable, Pagination } from "../../../../components/common";

export default function TicketTable({ columns, rows }) {
  const [page, setPage] = useState(1);
  const total = Math.ceil(rows.length / 10);
  const current = Math.min(page, total || 1);
  return (
    <>
      <DataTable columns={columns} data={rows} page={current} pageSize={10}
        onSortChange={() => setPage(1)} emptyMessage="No records available" />
      {total > 1 && <Pagination page={current} totalPages={total} onPageChange={setPage} />}
    </>
  );
}
