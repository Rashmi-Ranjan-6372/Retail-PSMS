import { readCollection } from "../../../api/collection.js";
import api from "../../../api/api.js";
import { ENDPOINTS } from "../../../api/endpoints.js";
import { offers } from "./catalog.js";

const resources = {
  products: {
    list: ENDPOINTS.PRODUCTS,
    create: ENDPOINTS.CREATE_PRODUCT,
    update: ENDPOINTS.UPDATE_PRODUCT,
    activate: ENDPOINTS.ACTIVATE_PRODUCT,
    deactivate: ENDPOINTS.DEACTIVATE_PRODUCT,
  },
  variants: {
    list: ENDPOINTS.PRODUCT_VARIANTS,
    create: ENDPOINTS.PRODUCT_VARIANTS,
    update: ENDPOINTS.PRODUCT_VARIANT,
  },
  categories: {
    list: ENDPOINTS.PRODUCT_CATEGORIES,
    create: ENDPOINTS.PRODUCT_CATEGORIES,
    update: ENDPOINTS.PRODUCT_CATEGORY,
    activate: ENDPOINTS.RESTORE_PRODUCT_CATEGORY,
    deactivate: ENDPOINTS.DEACTIVATE_PRODUCT_CATEGORY,
  },
  manufacturers: {
    list: ENDPOINTS.MANUFACTURERS,
    create: ENDPOINTS.CREATE_MANUFACTURER,
    update: ENDPOINTS.UPDATE_MANUFACTURER,
    activate: ENDPOINTS.RESTORE_MANUFACTURER,
    deactivate: ENDPOINTS.DEACTIVATE_MANUFACTURER,
  },
  customers: {
    list: ENDPOINTS.CUSTOMERS,
    create: ENDPOINTS.CUSTOMERS,
    update: ENDPOINTS.CUSTOMER,
    activate: ENDPOINTS.ACTIVATE_CUSTOMER,
    deactivate: ENDPOINTS.DEACTIVATE_CUSTOMER,
  },
  suppliers: {
    list: ENDPOINTS.SUPPLIERS,
    create: ENDPOINTS.CREATE_SUPPLIER,
    update: ENDPOINTS.UPDATE_SUPPLIER,
    activate: ENDPOINTS.ACTIVATE_SUPPLIER,
    deactivate: ENDPOINTS.DEACTIVATE_SUPPLIER,
  },
  "sales-offers": {
    list: ENDPOINTS.SALES_OFFERS,
    create: ENDPOINTS.CREATE_SALES_OFFER,
    update: ENDPOINTS.UPDATE_SALES_OFFER,
    activate: ENDPOINTS.ACTIVATE_SALES_OFFER,
    deactivate: ENDPOINTS.DEACTIVATE_SALES_OFFER,
  },
};

export async function list(section, active, signal) {
  if (section === "branches") {
    const { data } = await api.get(ENDPOINTS.BRANCHES_FILTER, { params: { status: "active" }, signal });
    return data.data;
  }
  if (active == null && ["customers", "products", "categories"].includes(section)) {
    const groups = await Promise.all([list(section, true, signal), list(section, false, signal)]);
    return groups.flat();
  }
  const url = section === "customers" && active === false
    ? ENDPOINTS.INACTIVE_CUSTOMERS
    : resources[section].list;
  const rows = await readCollection(api, url, signal, { is_active: active });
  return rows.filter(row => active == null || row.is_active === active).map(row => {
    if (section === "customers") return { ...row.customer, ...row };
    if (section === "sales-offers") return {
      ...row, discount: row.discount_type === "FLAT" ? `₹${row.flat_discount_amount}` : `${row.discount_percentage}%`,
      typeLabel: offers[row.offer_type]?.[0],
    };
    return row;
  });
}

export function save(section, id, data) {
  const resource = resources[section];
  return id == null ? api.post(resource.create, data) : api.patch(resource.update(id), data);
}

export function toggle(section, row) {
  const resource = resources[section];
  if (section === "variants") {
    return api.patch(resource.update(row.id), { is_active: !row.is_active });
  }
  const url = row.is_active ? resource.deactivate(row.id) : resource.activate(row.id);
  return section === "categories" ? api.post(url) : api.patch(url);
}
