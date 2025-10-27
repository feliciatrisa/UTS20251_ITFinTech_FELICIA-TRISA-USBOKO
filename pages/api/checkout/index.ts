import type { NextApiResponse } from "next";
import { dbConnect } from "../../../lib/mongodb";
import Product from "../../../models/Product";
import Checkout from "../../../models/Checkout";
import User from "../../../models/User";
import { withAuth, AuthenticatedRequest } from "../../../lib/auth";

type CheckoutItem = { productId: string; qty: number };
type CheckoutBody = { items: CheckoutItem[]; email: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}
function isCheckoutBody(v: unknown): v is CheckoutBody {
  if (!isRecord(v)) return false;
  const items = (v as any).items;
  const email = (v as any).email;
  if (!Array.isArray(items) || typeof email !== "string") return false;
  return items.every(
    (x) =>
      isRecord(x) &&
      typeof (x as any).productId === "string" &&
      typeof (x as any).qty === "number" &&
      (x as any).qty > 0
  );
}

async function safeJson(res: Response): Promise<any> {
  const text = await res.text().catch(() => "");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { _nonJsonBody: text.slice(0, 2000) };
  }
}

async function createXenditInvoice(
  externalId: string,
  amount: number,
  email: string,
  phone?: string
) {
  const secret = process.env.XENDIT_SECRET_KEY;
  const base = process.env.NEXT_PUBLIC_BASE_URL;
  if (!secret || !base) {
    return { invoiceUrl: undefined, status: 0, raw: { error: "missing_xendit_env" } };
  }
  const auth = Buffer.from(`${secret}:`).toString("base64");

  const invoiceData: any = {
    external_id: externalId,
    amount,
    payer_email: email,
    success_redirect_url: `${base}/payment/${externalId}`,
    failure_redirect_url: `${base}/payment/${externalId}?fail=1`,
    currency: "IDR",
  };

  if (phone) {
    invoiceData.metadata = { phone_number: phone };
  }

  const resp = await fetch("https://api.xendit.co/v2/invoices", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify(invoiceData),
  });

  const status = resp.status;
  const json = (await safeJson(resp)) as Record<string, unknown>;

  const invoiceUrl =
    (typeof json.invoice_url === "string" && json.invoice_url) ||
    (typeof (json as any)["invoice_url"] === "string" &&
      ((json as any)["invoice_url"] as string)) ||
    undefined;

  return { invoiceUrl, status, raw: json };
}

function formatCheckoutWA(
  items: Array<{ name: string; qty: number; price: number }>,
  total: number,
  invoiceUrl?: string,
  orderId?: string
) {
  const list = items
    .map((it, i) => {
      const lineTotal = (it.price || 0) * (it.qty || 0);
      return `${i + 1}. ${it.name} x${it.qty} — Rp ${lineTotal.toLocaleString("id-ID")}`;
    })
    .join("\n");

  return (
    `🛒 *Checkout Berhasil!*\n` +
    `────────────────────\n` +
    `Terima kasih sudah memesan di *O' Yum Cafe*. Kami sudah menyiapkan detail *Checkout* kamu:\n\n`+
    `🧾 *Nomor Pesanan:* ${orderId ?? '—'}\n`+
    `🟡 *Status:* *Menunggu Pembayaran*\n\n`+
    `────────────────────\n` +
    `*Ringkasan Pesanan*\n` +
    `${list}\n` +
    `💰 *Total yang harus dibayar:* Rp ${total.toLocaleString("id-ID")}\n` +
    `────────────────────\n\n` +
    `Silakan selesaikan pembayaran melalui tautan berikut:\n` +
    `🔗 ${invoiceUrl}\n\n` +
    `Terima kasih telah berbelanja di *O' Yum Cafe* ☕️\n` +
    `_Semoga harimu menyenangkan!_ 💚`
  );
}

/** Post ke URL dengan retry (untuk kasus WA not_ready/timeout) */
async function postWithRetry(url: string, body: any, headers: Record<string, string>) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 8000); // 8s timeout
      const r = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(t);

      const text = await r.text();
      const data = text
        ? (() => {
            try {
              return JSON.parse(text);
            } catch {
              return { _nonJsonBody: text.slice(0, 1000) };
            }
          })()
        : {};
      if (
        r.status === 503 &&
        (data?.error === "not_ready" || data?.error === "WhatsApp client not ready")
      ) {
        await new Promise((s) => setTimeout(s, 2000));
        continue; // coba lagi
      }
      return { ok: r.ok && data?.ok === true, status: r.status, data };
    } catch {
      if (attempt === 2) throw new Error("notify-server unreachable");
      await new Promise((s) => setTimeout(s, 1500));
    }
  }
  return { ok: false, status: 500, data: null };
}

async function handler(req: AuthenticatedRequest, res: NextApiResponse): Promise<void> {
  await dbConnect();

  // GET: daftar order (admin semua, user hanya miliknya)
  if (req.method === "GET") {
    try {
      const userId = req.user?.userId;
      const userRole = req.user?.role;

      if (!userId) {
        res.status(401).json({ ok: false, error: "User not authenticated" });
        return;
      }

      let orders;
      if (userRole === "admin") {
        orders = await Checkout.find({})
          .populate("items.productId", "name price")
          .populate("userId", "phone")
          .sort({ createdAt: -1 })
          .lean();
      } else {
        orders = await Checkout.find({ userId })
          .populate("items.productId", "name price")
          .sort({ createdAt: -1 })
          .lean();
      }

      res.status(200).json({ ok: true, orders });
      return;
    } catch (error) {
      console.error("Error fetching orders:", error);
      res.status(500).json({ ok: false, error: "Failed to fetch orders" });
      return;
    }
  }

  if (req.method !== "POST") {
  res.status(405).json({ ok: false, error: "method_not_allowed" });
  return;
}


  // Auth user
  const userId = req.user?.userId;
  if (!userId) {
    res.status(401).json({ ok: false, error: "User not authenticated" });
    return;
  }

  // Validasi body
  const bodyUnknown = req.body as unknown;
  if (!isCheckoutBody(bodyUnknown)) {
    res.status(400).json({ ok: false, error: "invalid_body" });
    return;
  }
  const { items, email } = bodyUnknown;

  // Ambil produk & hitung total
  const ids = items.map((it) => it.productId);
  const products = await Product.find({ _id: { $in: ids } }).lean();

  let amount = 0;
  for (const it of items) {
    const p = products.find((x) => String(x._id) === it.productId);
    if (!p) {
      res.status(400).json({ ok: false, error: "product_not_found", productId: it.productId });
      return;
    }
    amount += (p.price as number) * it.qty;
  }
  if (amount <= 0) {
    res.status(400).json({ ok: false, error: "amount_zero" });
    return;
  }

  // Simpan order lokal
  const order = await Checkout.create({
    userId,
    email,
    items,
    total: amount,
    status: "PENDING",
  });
  const orderId = String(order._id);

  // Buat invoice Xendit
  let invoiceUrl: string | undefined;
  try {
    // Ambil no. HP user
    const user = await User.findById(userId);
    const userPhone = user?.phone;

    const xenditResult = await createXenditInvoice(orderId, amount, email, userPhone);
    invoiceUrl = xenditResult.invoiceUrl;

    // Kirim WhatsApp via notify-server, sertakan DAFTAR ITEM
    try {
  if (user && user.phone && invoiceUrl) {
    console.log("📱 Attempting to send WhatsApp checkout notification to:", user.phone);

    // Susun list item untuk WA dari data produk + qty
    const itemsForWA = items.map((item) => {
      const product = products.find((p) => String(p._id) === String(item.productId));
      const price = Number((product as any)?.price ?? 0);
      const name  = String((product as any)?.name ?? "Unknown Product");
      const qty   = Number(item.qty ?? 1);
      return {
        name,
        qty,
        price,
        subtotal: price * qty,
      };
    });

    // Safety log kalau kosong (debug cepat)
    if (!Array.isArray(itemsForWA) || itemsForWA.length === 0) {
      console.warn("⚠️ itemsForWA kosong, ringkasan bisa jadi '—'");
    } else {
      console.log("🧾 itemsForWA:", itemsForWA);
    }

    // Fallback text (boleh dikirim; kalau notify-server abaikan, defaultText akan dipakai)
    const messageText = formatCheckoutWA(
      itemsForWA.map((i) => ({ name: i.name, qty: i.qty, price: i.price })),
      amount,
      invoiceUrl,
      orderId,
    );

    // Panggil API internal (payment-intent) — biar dia yang teruskan ke notify-server
    const appBase = (
      process.env.INTERNAL_BASE_URL ||
      process.env.NEXT_PUBLIC_BASE_URL ||
      "http://localhost:3000"
    ).replace(/\/+$/, "");

    const notifyUrl = `${appBase}/api/notify/payment-intent`;

    const r = await postWithRetry(
      notifyUrl,
      {
        phone: user.phone,
        invoiceUrl,
        total: Number(amount) || 0,
        orderId,
        items: itemsForWA,     // <-- penting: kirim agar notify-server bisa render list
        messageText,           // <-- optional override/fallback
        app: "O' Yum Cafe",
      },
      {
        "Content-Type": "application/json",
        // Header token TIDAK perlu di route internal ini
      }
    );

    if (!r.ok) {
      console.warn("⚠️ /api/notify/payment-intent failed", { status: r.status, data: r.data });
      // tidak fatal; lanjut proses checkout
    } else {
      console.log("✅ WA checkout intent dikirim via /api/notify/payment-intent");
      if (r.data?.warning) console.warn("ℹ️ payment-intent warning:", r.data.warning);
    }
  } else {
    console.log("📱 Skipping WhatsApp notification - no phone or no invoiceUrl");
  }
} catch (notifyErr: any) {
  console.warn("⚠️ notify payment-intent error:", notifyErr?.message || String(notifyErr));
  // lanjutkan checkout meski WA gagal
}



    if (!invoiceUrl) {
      res.status(200).json({
        ok: true,
        orderId,
        invoiceUrl: null,
        xenditStatus: xenditResult.status,
        xendit: xenditResult.raw,
      });
      return;
    }

    res.status(200).json({ ok: true, orderId, invoiceUrl });
    return;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(200).json({
      ok: true,
      orderId,
      invoiceUrl: null,
      error: message,
    });
    return;
  }
}

export default withAuth(handler);
