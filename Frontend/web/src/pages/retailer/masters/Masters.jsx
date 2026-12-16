import { useCallback } from "react";
import RecordList from "../../shared/records/RecordList";
import { masterMenu } from "../navigation/superAdminSidebar";
import { catalog } from "./catalog";
import { list, toggle } from "./masterApi";
import MasterForm from "./MasterForm";

const descriptions = {
  products: "Manage products, strengths and prescription requirements.",
  variants: "Manage pack sizes, loose sales, SKUs and barcodes.",
  categories: "Organize products by category and code.",
  manufacturers: "Manage product manufacturers and GST numbers.",
  suppliers: "Manage supplier contacts, licenses and opening balances.",
  customers: "Manage customer contact details and branch associations.",
  "sales-offers": "Manage discounts, eligibility and offer dates.",
};

export default function Masters({ section }) {
  const loadRows = useCallback(signal => list(section, undefined, signal), [section]);
  return (
    <RecordList section={section} item={catalog[section]} subtitle={descriptions[section]}
      icon={masterMenu.find(menu => menu.id === section).icon} loadRows={loadRows}
      changeActive={row => toggle(section, row)} Editor={MasterForm} />
  );
}
