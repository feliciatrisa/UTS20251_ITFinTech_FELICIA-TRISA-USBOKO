
const wweb = require("./wwebjs-client.js");

export interface SendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

/** Utility: nama aplikasi untuk branding pesan */
function getAppName() {
  return process.env.APP_NAME || "Otp Gateway System";
}

/** Utility: tanggal lokal ID */
function fmtDateID(d = new Date()) {
  return d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** ─────────────────────  Message Builders  ───────────────────── */
function formatOTPMessage(otp: string) {
  const app = getAppName();
  // WhatsApp formatting: *bold*, _italic_, ```monospace```
  // Pakai garis sederhana agar tampil rapi di WA.
  return (
    `🔐 *Verifikasi OTP*\n` +
    `────────────────────\n` +
    `Hai! Berikut *kode OTP* Anda:\n\n` +
    `\`\`\`\n${otp}\n\`\`\`\n` +
    `Berlaku sampai: _${fmtDateID(new Date(Date.now() + 5 * 60 * 1000))}_\n` +
    `JANGAN bagikan kode ini ke siapapun.\n\n` +
    `— ${app}`
  );
}

function formatCheckoutMessage(
  items: Array<{ name: string; qty: number; price: number }>,
  total: number,
  paymentLink?: string
) {
  const list = items
    .map((it, i) => {
      const lineTotal = (it.price || 0) * (it.qty || 0);
      return `${i + 1}. ${it.name} x${it.qty} — Rp ${lineTotal.toLocaleString("id-ID")}`;
    })
    .join("\n");

  let msg =
    `🛒 *Checkout Berhasil!*\n` +
    `────────────────────\n` +
    `${list}\n\n` +
    `💰 *Total:* Rp ${total.toLocaleString("id-ID")}\n`
    ;

  if (paymentLink) {
    msg += `\n🔗 *Bayar di sini:*\n${paymentLink}\n`;
  }

  msg += `\nTerima kasih! Lanjutkan pembayaran untuk menyelesaikan pesanan.\n— ${getAppName()}`;
  return msg;
}

function formatPaymentConfirmationMessage(orderId: string, amount: number, invoiceId?: string) {
  let msg =
    `🎉 *Pembayaran Berhasil* ✅\n` +
    `────────────────────\n` +
    `📄 *Order ID:* ${orderId}\n` +
    (invoiceId ? `🧾 *Invoice:* ${invoiceId}\n` : ``) +
    `💰 *Jumlah:* Rp ${amount.toLocaleString("id-ID")}\n` +
    `📅 *Tanggal:* ${fmtDateID()}\n\n` +
    `Terima kasih! Pesanan Anda akan segera diproses.\n— ${getAppName()}`;
  return msg;
}

/** ─────────────────────  Service  ───────────────────── */
class WhatsAppService {
  private _initStarted = false;
  private _firstWait = true;

  /** Mulai init (sekali per proses) */
  start() {
    if (this._initStarted) return;
    this._initStarted = true;
    // Jalankan initialize; biarkan internal retry kalau gagal
    wweb.initialize().catch(() => {});
  }

  /** Pastikan ready; tunggu lebih lama saat pertama kali (untuk scan QR) */
  private async _ready(): Promise<boolean> {
    this.start();
    const ms = this._firstWait ? 60_000 : 10_000; // 60s first call, 10s next
    const ok = await wweb.waitForReady(ms);
    if (ok) this._firstWait = false;
    return ok;
  }

  /** Kirim pesan bebas (markdown WA) */
  async sendMessage(phone: string, message: string) {
  const ready = await this._ready();
  if (!ready) return { success: false, error: "WhatsApp client belum siap" };
  try {
    const res = await wweb.sendMessage(phone, message);
    if (!res?.success) console.warn("[WA] sendMessage failed:", res?.error);
    return res;
  } catch (e: any) {
    console.error("[WA] sendMessage exception:", e?.message || e);
    return { success: false, error: e?.message || "sendMessage failed" };
  }
}

  

  /** Kirim OTP (tampilan menarik) */
  async sendOTP(phone: string, otp: string): Promise<SendResult> {
    const ready = await this._ready();
    if (!ready) return { success: false, error: "WhatsApp client belum siap" };
    try {
      const message = formatOTPMessage(otp);
      const res = await wweb.sendMessage(phone, message);
      return res;
    } catch (e: any) {
      return { success: false, error: e?.message || "sendOTP failed" };
    }
  }

  /** Kirim notifikasi checkout (dengan link pembayaran bila ada) */
  async sendCheckoutNotification(
    phone: string,
    items: Array<{ name: string; qty: number; price: number }>,
    total: number,
    paymentLink?: string
  ): Promise<SendResult> {
    const ready = await this._ready();
    if (!ready) return { success: false, error: "WhatsApp client belum siap" };
    try {
      const message = formatCheckoutMessage(items, total, paymentLink);
      const res = await wweb.sendMessage(phone, message);
      return res;
    } catch (e: any) {
      return { success: false, error: e?.message || "sendCheckoutNotification failed" };
    }
  }

  /** Kirim konfirmasi pembayaran */
  async sendPaymentConfirmation(
    phone: string,
    orderId: string,
    amount: number,
    invoiceId?: string
  ): Promise<SendResult> {
    const ready = await this._ready();
    if (!ready) return { success: false, error: "WhatsApp client belum siap" };
    try {
      // Jika wweb punya helper sendPaymentConfirmation boleh dipakai;
      // tapi kita tetap aman memakai message builder sendiri:
      const message = formatPaymentConfirmationMessage(orderId, amount, invoiceId);
      const res = await wweb.sendMessage(phone, message);
      return res;
    } catch (e: any) {
      return { success: false, error: e?.message || "sendPaymentConfirmation failed" };
    }
  }
}

/** === GLOBAL SINGLETON (aman untuk Next dev HMR) === */
declare global {
  // eslint-disable-next-line no-var
  var __WA_SERVICE__: WhatsAppService | undefined;
}

const wa = global.__WA_SERVICE__ ?? new WhatsAppService();
if (!global.__WA_SERVICE__) {
  global.__WA_SERVICE__ = wa;
  wa.start(); // kick-off init sekali saat modul pertama kali di-import
}

export const whatsappService = wa;
export { WhatsAppService };
