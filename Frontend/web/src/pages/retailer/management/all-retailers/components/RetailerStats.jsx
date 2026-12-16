import { FaStore, FaExclamationTriangle } from "react-icons/fa";
import RecordStats from "../../../../shared/records/RecordStats";

export default function RetailerStats(props) {
  return <RecordStats {...props} title="Retailers" icon={FaStore}
    extra={{ key: "expired", label: "Expired Subscriptions", icon: FaExclamationTriangle }} />;
}
