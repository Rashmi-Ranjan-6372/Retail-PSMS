import RecordActions from "../../../../shared/records/RecordActions";

export default function RetailerActions({ retailer, ...actions }) {
  return <RecordActions record={retailer} editLabel="Edit retailer" {...actions} />;
}
