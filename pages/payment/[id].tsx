import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";

/** Fetch JSON aman: tidak crash kalau body kosong/HTML */
async function safeFetchJSON(input: RequestInfo, init?: RequestInit) {
  const res = await fetch(input, { cache: "no-store", ...init });
  const text = await res.text().catch(() => "");
  let data: any = null;
  if (text) {
    try { data = JSON.parse(text); }
    catch { data = { _nonJsonBody: text }; }
  }
  if (!res.ok) {
    const msg = (data && (data.error || data.message)) || res.statusText || `HTTP ${res.status}`;
    const err: any = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return { data, status: res.status };
}

export default function PaymentStatusPage() {
  const router = useRouter();
  const { id } = router.query as { id?: string };

  const [status, setStatus] = useState<string>("CHECKING");
  const [amount, setAmount] = useState<number | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [notificationSent, setNotificationSent] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  async function sendPaidWhatsapp(ph: string, orderId: string, amt?: number) {
    setNotifError(null);
    try {
      const res = await fetch("/api/whatsapp/payment-confirmation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ phone: ph, orderId, amount: amt || 0, invoiceId: orderId }),
      });
      const txt = await res.text().catch(() => "");
      let data: any = {};
      if (txt) { try { data = JSON.parse(txt); } catch { data = { _nonJsonBody: txt }; } }

      if (res.ok && data?.success === true) return true;

      const msg = data?.error || data?._nonJsonBody || `HTTP ${res.status}`;
      setNotifError(String(msg).slice(0, 200));
      return false;
    } catch (e: any) {
      setNotifError(String(e?.message || e));
      return false;
    }
  }

  useEffect(() => {
    if (!id) return;

    async function check() {
      try {
        const { data } = await safeFetchJSON(`/api/checkout/${id}`, { cache: "no-store" });
        // ekspektasi: { ok, status, amount, phone, orderId }
        setStatus(String(data?.status || "UNKNOWN"));
        setAmount(typeof data?.amount === "number" ? data.amount : null);
        setPhone(data?.phone || null);
        setLoading(false);

        if (String(data?.status).toUpperCase() === "LUNAS" && !notificationSent && data?.phone) {
          const ok = await sendPaidWhatsapp(String(data.phone), String(id), data?.amount);
          if (ok) setNotificationSent(true);
        }
      } catch {
        // biarkan polling lanjut
      }
    }

    check();
    pollingRef.current = setInterval(check, 3000); // 3 detik
    return () => { if (pollingRef.current) clearInterval(pollingRef.current); };
  }, [id, notificationSent]);

  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <h1 className="text-2xl font-semibold mb-4">Payment Status</h1>

      {loading ? (
        <div className="text-neutral-300">Mengecek status pembayaran…</div>
      ) : (
        <div className="space-y-3">
          <div><span className="text-neutral-400">Order ID:</span> <span className="font-mono">{id}</span></div>
          <div><span className="text-neutral-400">Status:</span> <span className="font-semibold">{status}</span></div>
          <div>
            <span className="text-neutral-400">Total:</span>{" "}
            <span className="font-semibold">
              {typeof amount === "number" ? `Rp${amount.toLocaleString("id-ID")}` : "-"}
            </span>
          </div>
          <div><span className="text-neutral-400">WA:</span> <span className="font-semibold">{phone || "-"}</span></div>

          {String(status).toUpperCase() === "LUNAS" ? (
            <div className={`rounded-xl p-4 border ${notificationSent ? "bg-green-500/10 border-green-500/20" : notifError ? "bg-red-500/10 border-red-500/20" : "bg-green-500/10 border-green-500/20"}`}>
              {notificationSent ? (
                <>✅ Pembayaran <b>LUNAS</b>. Notifikasi WhatsApp <b>terkirim</b>.</>
              ) : notifError ? (
                <>✅ Pembayaran <b>LUNAS</b>. <span className="text-red-300">Gagal kirim WA:</span> {notifError}</>
              ) : (
                <>✅ Pembayaran <b>LUNAS</b>. Mengirim notifikasi WhatsApp…</>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-yellow-500/10 border border-yellow-500/20 p-4">
              ⏳ Menunggu pembayaran… halaman akan update otomatis.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
