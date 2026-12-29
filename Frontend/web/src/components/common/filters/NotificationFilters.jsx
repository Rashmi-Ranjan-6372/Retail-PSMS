import { useState } from "react";
import { BsSliders } from "react-icons/bs";
import { OutlineButton } from "../buttons";
import FilterSection from "./FilterSection";
import SearchFilter from "./SearchFilter";
import { Box, SimpleGrid } from "@chakra-ui/react";
import { TextInput } from "../inputs";
import StatusFilter from "./StatusFilter";

const folders = { "": "Inbox", archive: "Archive", snoozed: "Snoozed", trash: "Trash" };
const priorities = { low: "Low", normal: "Normal", high: "High", critical: "Critical" };

export default function NotificationFilters({ filters, types, onChange, compact }) {
  const [expanded, setExpanded] = useState(false);
  const count = Object.keys(filters).length;

  function select(key, label, choices) {
    return (
      <StatusFilter
        size={compact ? "sm" : undefined}
        label={label}
        value={filters[key] || ""}
        options={Object.entries(choices).map(([value, text]) => ({ value, label: text }))}
        onChange={event => onChange(key, event.target.value)}
      />
    );
  }

  const type = select("notification_type", "Notification type", { "": "All types", ...types });
  if (compact) return type;

  return (
    <>
      <OutlineButton display={{ base: "inline-flex", md: "none" }} leftIcon={<BsSliders />}
        aria-expanded={expanded} aria-controls="notification-filters" onClick={() => setExpanded(!expanded)}>
        {expanded ? "Hide filters" : "Search & filters"}{count ? ` (${count})` : ""}
      </OutlineButton>
      <Box id="notification-filters" display={{ base: expanded ? "block" : "none", md: "block" }}>
        <FilterSection activeFilterCount={count} onReset={() => onChange()}>
          <SimpleGrid columns={{ base: 1, sm: 2, lg: 4, "2xl": 7 }} spacing={4} pt={1}>
            {select("folder", "Folder", folders)}
            <SearchFilter label="Search" placeholder="" value={filters.search || ""} maxLength={200}
              onChange={event => onChange("search", event.target.value)} />
            {type}
            {select("priority", "Priority", { "": "All priorities", ...priorities })}
            {select("is_read", "Read status", { "": "All", true: "Read", false: "Unread" })}
            <TextInput size="sm" type="date" label="From" value={filters.start || ""} max={filters.end}
              onChange={event => onChange("start", event.target.value)} />
            <TextInput size="sm" type="date" label="Through" value={filters.end || ""} min={filters.start}
              onChange={event => onChange("end", event.target.value)} />
          </SimpleGrid>
        </FilterSection>
      </Box>
    </>
  );
}
