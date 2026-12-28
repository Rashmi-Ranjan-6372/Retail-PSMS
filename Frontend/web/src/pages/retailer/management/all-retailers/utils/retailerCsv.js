const requiredRetailerColumns = [
  "retailer_name",
  "owner_name",
  "mobile",
  "email",
  "branch_name",
  "plan_id",
  "billing_cycle",
  "start_date",
];

const parseCsvRows = (source) => {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
      continue;
    }

    if (character === '"' && cell.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }

  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
};

export const parseRetailerCsv = (source) => {
  const rows = parseCsvRows(source.replace(/^\uFEFF/, ""));
  if (rows.length < 2) {
    throw new Error("The CSV must include a header and at least one retailer row.");
  }

  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const missingHeaders = requiredRetailerColumns.filter(
    (header) => !headers.includes(header),
  );
  if (missingHeaders.length) {
    throw new Error(`Missing required columns: ${missingHeaders.join(", ")}.`);
  }

  const records = [];
  const errors = [];
  rows.slice(1).forEach((cells, index) => {
    const rowNumber = index + 2;
    const record = Object.fromEntries(
      headers.map((header, headerIndex) => [
        header,
        String(cells[headerIndex] ?? "").trim(),
      ]),
    );
    const rowProblems = requiredRetailerColumns
      .filter((field) => !record[field])
      .map((field) => `${field} is required`);

    if (record.plan_id && !/^\d+$/.test(record.plan_id)) {
      rowProblems.push("plan_id must be a number");
    }
    if (
      record.billing_cycle &&
      !["monthly", "quarterly", "yearly"].includes(record.billing_cycle.toLowerCase())
    ) {
      rowProblems.push("billing_cycle must be monthly, quarterly or yearly");
    }
    if (record.start_date && !/^\d{4}-\d{2}-\d{2}$/.test(record.start_date)) {
      rowProblems.push("start_date must use YYYY-MM-DD format");
    }

    if (rowProblems.length) {
      errors.push(`Row ${rowNumber}: ${rowProblems.join(", ")}`);
      return;
    }

    records.push({
      rowNumber,
      data: {
        retailer_name: record.retailer_name,
        owner_name: record.owner_name,
        mobile: record.mobile,
        email: record.email,
        branch_name: record.branch_name,
        plan_id: Number(record.plan_id),
        billing_cycle: record.billing_cycle.toLowerCase(),
        start_date: record.start_date,
        address: record.address || "",
        gst_number: record.gst_number || "",
        license_number: record.license_number || "",
      },
    });
  });

  return { records, errors };
};

export const downloadRetailerCsvTemplate = () => {
  const headers = [
    ...requiredRetailerColumns,
    "address",
    "gst_number",
    "license_number",
  ];
  const url = URL.createObjectURL(
    new Blob([`${headers.join(",")}\n`], { type: "text/csv;charset=utf-8;" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "retailer-import-template.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};
