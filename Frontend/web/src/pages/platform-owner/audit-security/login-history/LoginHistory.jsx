import { useState } from "react";
import { Stack } from "@chakra-ui/react";
import { DataTable, FilterSection, StatusFilter } from "../../../../components/common";
import { spacing } from "../../../../styles/common/spacing";

export default function LoginHistory() {
  const [status, setStatus] = useState("");
  return (
    <Stack spacing={spacing.xl}>
      <FilterSection activeFilterCount={status ? 1 : 0} onReset={() => setStatus("")}>
        <StatusFilter label="Login result" value={status} onChange={e => setStatus(e.target.value)}
          options={[
            { value: "", label: "All attempts" },
            { value: "Successful", label: "Successful" },
            { value: "Failed", label: "Failed" },
          ]} />
      </FilterSection>
      <DataTable
        columns={["User", "Result", "IP address", "Login time", "Logout time"].map(Header => ({
          Header, accessor: Header, sortable: false,
        }))}
        data={[]}
        emptyMessage={status ? `${status} login records are unavailable.` : "Login records are unavailable."}
      />
    </Stack>
  );
}
