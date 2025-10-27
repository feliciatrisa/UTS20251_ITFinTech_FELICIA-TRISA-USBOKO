// lib/notify.ts
// lib/notify.ts
function getNotifyBase(): string {
  const raw =
    process.env.NOTIFY_SERVER_URL ||
    (process.env.NODE_ENV !== "production" ? "http://localhost:3001" : "");
  const base = (raw || "").replace(/\/+$/, "");
  console.log("🔗 [notify] NOTIFY_SERVER_URL =", base || "<EMPTY>");

  if (!base) {
    throw new Error("NOTIFY_SERVER_URL kosong. Set di .env (wajib URL publik di production).");
  }
  if (!/^https?:\/\//i.test(base)) {
    throw new Error(`NOTIFY_SERVER_URL harus absolut (http/https). Dapat: ${base}`);
  }
  // cegah salah set ke Next.js
  const nextBases = [
    process.env.NEXT_PUBLIC_BASE_URL?.replace(/\/+$/,""),
    "http://localhost:3000",
    "https://localhost:3000",
  ].filter(Boolean) as string[];
  if (nextBases.includes(base)) {
    throw new Error(`NOTIFY_SERVER_URL mengarah ke host Next.js (${base}). Harus ke notify-server (3001/ngrok lain).`);
  }
  return base;
}

async function postJson(url: string, body: unknown, headers: Record<string,string> = {}) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const text = await r.text().catch(() => "");
  const data = text ? (()=>{ try { return JSON.parse(text); } catch { return { _nonJsonBody: text }; } })() : {};
  return { ok: r.ok, status: r.status, data, text };
}

export async function sendOtpViaNotify(phone: string, otp: string) {
  let p = String(phone || "").replace(/[^\d]/g, "");
  if (p.startsWith("0")) p = "62" + p.slice(1);
  if (!p.startsWith("62")) p = "62" + p;

  const base = getNotifyBase();
  const headers: Record<string,string> = {};
  if (process.env.NOTIFY_INTERNAL_TOKEN) headers["X-Internal-Token"] = process.env.NOTIFY_INTERNAL_TOKEN;

  const url = `${base}/send-otp`;
  console.log("📤 [notify] POST", url, { phone: p, otp: "******" });

  const { ok, status, data, text } = await postJson(url, { phone: p, otp }, headers);
  if (!ok) {
    throw new Error(`send-otp failed (${status}) → base=${base} : ${data?._nonJsonBody || data?.error || text?.slice(0,180) || "unknown"}`);
  }
  return true;
}
