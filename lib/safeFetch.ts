// lib/safeFetch.ts
export async function fetchJSON(input: RequestInfo, init?: RequestInit) {
  const res = await fetch(input, init);
  const text = await res.text().catch(() => "");

  // coba parse JSON aman
  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      // log potongan untuk debug
      console.error("[fetchJSON] Invalid JSON from", input, "→", text.slice(0, 300));
      // kalau butuh, lempar error yang lebih jelas
      throw new Error(`Invalid JSON response (${res.status}) from ${String(input)}`);
    }
  }

  if (!res.ok) {
    // coba ambil error dari JSON, kalau tidak ada pakai statusText
    const msg = (data && (data.error || data.message)) || res.statusText || "Request failed";
    const err: any = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return { data, status: res.status, raw: text };
}
