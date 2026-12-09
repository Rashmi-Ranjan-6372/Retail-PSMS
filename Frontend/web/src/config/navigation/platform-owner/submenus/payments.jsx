import {
  FaChartBar,
  FaChartLine,
  FaExclamationTriangle,
  FaFileAlt,
  FaMoneyBillWave,
  FaReceipt,
} from "react-icons/fa";

const paymentsSubmenu = [
      {
        id: "payment-history",
        label: "Payment History",
        icon: FaReceipt,
        path: "/payments/history",
      },
      {
        id: "pending-payments",
        label: "Pending Payments",
        icon: FaMoneyBillWave,
        path: "/payments/pending",
      },
      {
        id: "failed-payments",
        label: "Failed Payments",
        icon: FaExclamationTriangle,
        path: "/payments/failed",
      },
      {
        id: "refund-requests",
        label: "Refund Requests",
        icon: FaMoneyBillWave,
        path: "/payments/refunds",
      },
      {
        id: "payment-invoices",
        label: "Invoices",
        icon: FaFileAlt,
        path: "/payments/invoices",
      },
      {
        id: "payment-revenue-overview",
        label: "Revenue Overview",
        icon: FaChartLine,
        path: "/payments/revenue",
      },
      {
        id: "tax-report",
        label: "Tax Report",
        icon: FaChartBar,
        path: "/payments/tax",
      },
    ];

export default paymentsSubmenu;
