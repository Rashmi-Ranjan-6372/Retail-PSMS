import ReportPage from "../../shared/reports/ReportPage";
import overview from "./platform-overview/PlatformOverview";
import retailers from "../../retailer/reports/RetailerReport";
import branches from "./branch-report/BranchReport";
import subscriptions from "./subscription-report/SubscriptionReport";
import payments from "./revenue-payment-report/RevenuePaymentReport";
import users from "./user-report/UserReport";
import system from "./system-report/SystemReport";
import { loadReport } from "./shared/loadReport";
const reports = {
  "platform-overview-report": overview,
  "retailer-report": retailers,
  "branch-report": branches,
  "subscription-report": subscriptions,
  "platform-revenue-report": payments,
  "user-report": users,
  "system-report": system,
};

export default function PlatformReports({ section, title, initialSearch }) {
  const report = reports[section];
  return <ReportPage report={report} title={title} initialSearch={initialSearch} loadReport={loadReport}
    fallback={report === overview ? "/dashboard" : "/reports/overview"} />;
}
