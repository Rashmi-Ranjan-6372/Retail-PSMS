import {
  FaChartPie,
  FaStore,
} from "react-icons/fa";

const retailerManagementSubmenu = [
      {
        id: "retailers",
        label: "All Retailers",
        icon: FaStore,
        path: "/retailers",
      },
      {
        id: "retailer-statistics",
        label: "Retailer Analytics",
        icon: FaChartPie,
        path: "/retailers/statistics",
      },
    ];

export default retailerManagementSubmenu;
