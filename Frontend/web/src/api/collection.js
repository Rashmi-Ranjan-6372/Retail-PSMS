// Global filters, totals and exports need all rows, including later API pages.
export async function readPages(client, endpoint, signal, params = {}) {
  const records = [];
  for (let page = 1; ; page++) {
    const { data } = await client.get(endpoint, { signal, params: { page_size: 100, ...params, page } });
    const payload = data.data ?? data;
    const rows = payload.results ?? payload.data ?? payload;
    const more = data.next || payload.next || page < data.pages;
    if (!Array.isArray(rows) || (more && !rows.length)) throw new Error("Invalid list response");
    records.push(...rows);
    if (!more) return { records, metadata: data };
  }
}

export async function readCollection(...args) {
  return (await readPages(...args)).records;
}

// Older pickers and exports require a complete list. Explicit page requests
// never enter this path. Reuse page one and keep the original response shape.
export async function completeCollection(client, response) {
  const { data, config } = response;
  if (!data?.auto_paginated || config.method !== "get") return response;
  const nested = !Array.isArray(data.data);
  const records = nested ? data.data.data : data.data;
  const account = globalThis.localStorage?.getItem("user");
  for (let page = 2; page <= data.pages; page++) {
    const next = await client.get(config.url, {
      signal: config.signal,
      params: { ...config.params, page, page_size: data.page_size },
    });
    if (account !== globalThis.localStorage?.getItem("user") || next.data.page !== page) {
      throw new Error("Collection changed. Refresh to reload.");
    }
    records.push(...(nested ? next.data.data.data : next.data.data));
  }
  if (data.plain_list) response.data = records;
  else for (const key of ["auto_paginated", "page", "page_size", "pages"]) delete data[key];
  return response;
}
