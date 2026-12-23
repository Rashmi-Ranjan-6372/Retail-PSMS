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
