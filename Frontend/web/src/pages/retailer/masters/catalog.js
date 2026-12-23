const text = (key, label, maxLength, required = false) => ({ key, label, maxLength, required });
const name = (length = 255) => text("name", "Name", length, true);
const relation = (key, source) => ({ key, source, label: key[0].toUpperCase() + key.slice(1), required: true });
const quantity = (key, label) => ({ key, label, type: "number", min: 1, step: 1, required: true });
const amount = (key, label) => ({ key, label, type: "number", min: 0.01, step: 0.01, required: true });
const phone = (key, label, required = true) => ({ ...text(key, label, 15, required), type: "tel" });
const email = { key: "email", label: "Email", type: "email" };
const address = { key: "address", label: "Address", type: "area" };
const gst = text("gst_no", "GST number", 20);
const category = relation("category", "categories");
const manufacturer = relation("manufacturer", "manufacturers");
const product = relation("product", "products");

export const offers = {
  PRODUCT_DISCOUNT: ["Product discount", product],
  CATEGORY_DISCOUNT: ["Category discount", category],
  MANUFACTURER_DISCOUNT: ["Manufacturer discount", manufacturer],
  BUY_X_GET_Y: ["Buy X get Y", quantity("buy_quantity", "Buy quantity"), quantity("free_quantity", "Free quantity")],
  QUANTITY_DISCOUNT: ["Quantity discount", quantity("minimum_quantity", "Minimum quantity")],
  BILL_AMOUNT_DISCOUNT: ["Bill amount discount", amount("minimum_bill_amount", "Minimum bill (₹)")],
  EXPIRY_CLEARANCE: ["Expiry clearance", quantity("expiry_before_days", "Days before expiry")],
  MEMBER_DISCOUNT: ["Member discount", text("member_type", "Member type", 100, true)],
  FESTIVAL_OFFER: ["Festival offer"],
  FLAT_DISCOUNT: ["Flat discount"],
};

const offerFields = Object.entries(offers).flatMap(([type, [, ...fields]]) =>
  fields.map(field => ({ ...field, when: values => values.offer_type === type })),
);

export const catalog = {
  products: {
    singular: "Product", title: "Products",
    fields: [name(), text("strength", "Strength", 100), category, manufacturer,
    { key: "prescription_required", label: "Prescription required", type: "checkbox" }],
    columns: { name: "Product", strength: "Strength", category_name: "Category", manufacturer_name: "Manufacturer", prescription_required: "Prescription" },
  },
  variants: {
    singular: "Variant", title: "Product Variants",
    fields: [product, text("variant_name", "Variant name", 100, true),
      { ...quantity("units_per_pack", "Units per pack"), initial: 1 },
      text("sku", "SKU", 100), text("barcode", "Barcode", 100),
      { key: "loose_sale_allowed", label: "Allow loose sales", type: "checkbox", initial: true }],
    columns: { variant_name: "Variant", product_name: "Product", units_per_pack: "Units per pack", sku: "SKU", barcode: "Barcode" },
  },
  categories: {
    singular: "Category", title: "Categories",
    fields: [name(100), text("code", "Category code", 20), { key: "description", label: "Description", type: "area" }],
    columns: { name: "Category", code: "Code", description: "Description" },
  },
  manufacturers: {
    singular: "Manufacturer", title: "Manufacturers", fields: [name(), gst],
    columns: { name: "Manufacturer", gst_no: "GST number", branch_name: "Branch" },
  },
  suppliers: {
    singular: "Supplier", title: "Suppliers",
    fields: [name(), text("contact_person", "Contact person", 255), phone("phone", "Phone"),
    phone("alternate_phone", "Alternate phone", false), email, gst, text("drug_license_no", "Drug license number", 50),
    { ...amount("opening_balance", "Opening balance (₹)"), initial: 0, min: 0 },
    text("city", "City", 100), text("state", "State", 100), text("pincode", "PIN code", 10), address],
    columns: { name: "Supplier", phone: "Phone", contact_person: "Contact", city: "City", branch_names: "Branches" },
  },
  customers: {
    singular: "Customer", title: "Customers",
    fields: [name(150), phone("mobile", "Mobile number"),
      { key: "credit_limit", label: "Credit limit (₹, blank for unlimited)", type: "number", min: 0, step: 0.01 }, email, address],
    columns: { name: "Customer", mobile: "Mobile", credit_limit: "Credit limit (₹)", email: "Email", branch_name: "Branch" },
  },
  "sales-offers": {
    singular: "Sales Offer", title: "Sales Offers",
    fields: [name(), {
      key: "offer_type", label: "Offer type", required: true, initial: "PRODUCT_DISCOUNT",
      options: Object.entries(offers).map(([value, [label]]) => [value, label]),
    }, ...offerFields, {
      key: "discount_type", label: "Discount type", required: true, initial: "PERCENTAGE",
      options: [["PERCENTAGE", "Percentage"], ["FLAT", "Flat amount"]],
    },
    { ...amount("discount_percentage", "Discount (%)"), max: 100, when: v => v.discount_type === "PERCENTAGE" },
    { ...amount("flat_discount_amount", "Discount (₹)"), when: v => v.discount_type === "FLAT" },
    { key: "start_date", label: "Start date", type: "date", required: true },
    { key: "end_date", label: "End date", type: "date", required: true }],
    columns: { name: "Offer", offer_type: "Type", discount: "Discount", start_date: "Starts", end_date: "Ends" },
  },
};

export function initialValues(fields, row) {
  return Object.fromEntries(fields.map(f => [f.key, row?.[f.key] ?? f.initial ?? (f.type === "checkbox" ? false : "")]));
}

export function payload(fields, values) {
  return Object.fromEntries(fields.map(f => {
    const value = values[f.key];
    if (f.when && !f.when(values)) return [f.key, null];
    if (f.source || f.type === "number") return [f.key, value === "" ? null : Number(value)];
    return [f.key, typeof value === "string" ? value.trim() : value];
  }));
}
