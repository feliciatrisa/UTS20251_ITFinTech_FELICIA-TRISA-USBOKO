
// import type { NextApiRequest, NextApiResponse } from "next";

// /** Ambil base URL notify-server dari ENV + bersihkan trailing slash */
// function getNotifyBase() {
//   const raw =
//     process.env.NOTIFY_SERVER_URL ||
//     (process.env.NODE_ENV !== "production" ? "http://localhost:3001" : "");
//   if (!raw) throw new Error("NOTIFY_SERVER_URL belum diset");
//   const base = raw.trim().replace(/\/+$/, "");
//   // Log 1x supaya gampang ngecek salah alamat (jangan ke domain Next.js sendiri)
//   console.log("[whatsapp/payment-confirmation] proxy to:", base);
//   return base;
// }

// /** Fetch dengan timeout + parse JSON aman */
// async function fetchJsonSafe(url: string, init?: RequestInit, timeoutMs = 8000) {
//   const controller = new AbortController();
//   const t = setTimeout(() => controller.abort(), timeoutMs);
//   try {
//     const res = await fetch(url, { ...init, signal: controller.signal });
//     const text = await res.text().catch(() => "");
//     let data: any = {};
//     if (text) {
//       try {
//         data = JSON.parse(text);
//       } catch {
//         data = { _nonJsonBody: text };
//       }
//     }
//     return { res, data };
//   } finally {
//     clearTimeout(t);
//   }
// }

// /** Normalisasi nomor ke 62… */
// function normalizeTo62(phone: string) {
//   let p = String(phone || "").replace(/[^\d]/g, "");
//   if (!p) return p;
//   if (p.startsWith("0")) p = "62" + p.slice(1);
//   if (!p.startsWith("62")) p = "62" + p;
//   return p;
// }

// export default async function handler(req: NextApiRequest, res: NextApiResponse) {
//   res.setHeader("Content-Type", "application/json; charset=utf-8");
//   res.setHeader("Cache-Control", "no-store");

//   if (req.method !== "POST") {
//     return res.status(405).json({ success: false, error: "Method not allowed" });
//   }

//   try {
//     const { phone, orderId, amount, invoiceId } = (req.body || {}) as {
//       phone?: string;
//       orderId?: string;
//       amount?: number;
//       invoiceId?: string;
//     };

//     if (!phone || !orderId) {
//       return res.status(400).json({ success: false, error: "phone & orderId required" });
//     }

//     const p = normalizeTo62(phone);
//     if (!p) {
//       return res.status(400).json({ success: false, error: "invalid phone" });
//     }

//     const base = getNotifyBase();
//     const { res: r, data } = await fetchJsonSafe(`${base}/send-payment-confirmation`, {
//       method: "POST",
//       headers: {
//         "Content-Type": "application/json",
//         ...(process.env.NOTIFY_INTERNAL_TOKEN
//           ? { "X-Internal-Token": process.env.NOTIFY_INTERNAL_TOKEN }
//           : {}),
//       },
//       body: JSON.stringify({ phone: p, orderId, amount, invoiceId }),
//     });

//     if (!r.ok || data?.ok !== true) {
//       // Kembalikan info yang membantu debug: status + cuplikan body (HTML → kelihatan 404 Next)
//       const snippet =
//         (data && (data.error || data._nonJsonBody)) || r.statusText || `HTTP ${r.status}`;
//       return res
//         .status(500)
//         .json({ success: false, error: `notify-server failed (${r.status}): ${String(snippet).slice(0, 300)}` });
//     }

//     return res.status(200).json({ success: true });
//   } catch (e: any) {
//     const msg =
//       e?.name === "AbortError"
//         ? "notify-server timeout"
//         : e?.message || String(e);
//     return res.status(500).json({ success: false, error: msg });
//   }
// }


import type { NextApiRequest, NextApiResponse } from "next";

function getNotifyBase() {
  const raw =
    process.env.NOTIFY_SERVER_URL ||
    (process.env.NODE_ENV !== "production" ? "http://localhost:3001" : "");
  if (!raw) throw new Error("NOTIFY_SERVER_URL belum diset");
  const base = raw.trim().replace(/\/+$/, "");
  console.log("[whatsapp/payment-confirmation] proxy to:", base);
  return base;
}

async function fetchJsonSafe(url: string, init?: RequestInit, timeoutMs = 8000) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text().catch(() => "");
    let data: any = {};
    if (text) {
      try { data = JSON.parse(text); } catch { data = { _nonJsonBody: text }; }
    }
    return { res, data };
  } finally {
    clearTimeout(t);
  }
}

function normalizeTo62(phone: string) {
  let p = String(phone || "").replace(/[^\d]/g, "");
  if (!p) return p;
  if (p.startsWith("0")) p = "62" + p.slice(1);
  if (!p.startsWith("62")) p = "62" + p;
  return p;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }

  try {
    const { phone, orderId, amount, invoiceId } = (req.body || {}) as {
      phone?: string; orderId?: string; amount?: number; invoiceId?: string;
    };
    if (!phone || !orderId) {
      return res.status(400).json({ success: false, error: "phone & orderId required" });
    }

    const p = normalizeTo62(phone);
    if (!p) return res.status(400).json({ success: false, error: "invalid phone" });

    const base = getNotifyBase();
    const { res: r, data } = await fetchJsonSafe(`${base}/send-payment-confirmation`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.NOTIFY_INTERNAL_TOKEN ? { "X-Internal-Token": process.env.NOTIFY_INTERNAL_TOKEN } : {}),
      },
      body: JSON.stringify({ phone: p, orderId, amount, invoiceId }),
    });

    if (!r.ok || data?.ok !== true) {
      const snippet = (data && (data.error || data._nonJsonBody)) || r.statusText || `HTTP ${r.status}`;
      return res.status(500).json({ success: false, error: `notify-server failed (${r.status}): ${String(snippet).slice(0,300)}` });
    }

    return res.status(200).json({ success: true });
  } catch (e: any) {
    const msg = e?.name === "AbortError" ? "notify-server timeout" : e?.message || String(e);
    return res.status(500).json({ success: false, error: msg });
  }
}
