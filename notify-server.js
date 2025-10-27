console.log('🔧 Booting WA Notifier service...');

process.on('uncaughtException', (err) => console.error('💥 uncaughtException:', err));
process.on('unhandledRejection', (reason) => console.error('💥 unhandledRejection:', reason));

const express = require('express');
const bodyParser = require('body-parser');
const qrcode = require('qrcode');
const path = require('path');
const { Client, LocalAuth } = require('whatsapp-web.js');

const PORT = process.env.PORT || 3001;
const SESSION_ID = process.env.WW_SESSION_ID || 'whatsapp-session';
const HEADLESS = String(process.env.WW_HEADLESS || 'true') === 'true';
const DATA_PATH = process.env.WW_DATA_PATH
  ? path.resolve(process.env.WW_DATA_PATH)
  : path.resolve(process.cwd(), '.wwebjs_auth_service');

const state = { client: null, initializing: false, ready: false, lastQR: null, lastError: null };

function normalizePhoneToChatId(input) {
  if (!input) throw new Error('phone required');
  let p = String(input).trim().replace(/[^\d]/g, '');
  if (p.startsWith('0')) p = '62' + p.slice(1);
  if (p.length < 8) throw new Error('invalid phone');
  return `${p}@c.us`;
}

async function sendText(phone, text) {
  if (!state.ready) return { success: false, error: 'not_ready' };
  const chatId = normalizePhoneToChatId(phone);
  const msg = await state.client.sendMessage(chatId, text);
  return { success: true, messageId: msg?.id?._serialized };
}

async function sendOTP(phone, otp, {
  app = "O' Yum Cafe",
  customerName = "Pelanggan",
  reason = "Masuk",
  expiryMinutes = 5,
  deviceHint,
  locationHint,
  supportWa,
} = {}) {

  const text =
`Hai ${customerName}! 👋

Selamat datang di *${app}*. Untuk melanjutkan proses *${reason}*, silakan gunakan *kode OTP* berikut:

🔐 Kode OTP Anda : *${otp}*
🕒 *Masa berlaku:* ${expiryMinutes} menit  

Keamanan itu penting:
• *JANGAN* bagikan kode ini kepada siapa pun, termasuk yang mengaku dari ${app}.  
• Kami *tidak pernah* meminta OTP via telepon/DM.  
• Jika kamu tidak meminta kode, abaikan pesan ini.

Perlu bantuan?${supportWa ? ` Balas chat ini atau hubungi kami di *${supportWa}*.` : " Balas chat ini ya."}

Tim ${app} ☕️  
_Pesan ini dikirim otomatis oleh sistem kami._`;

  return sendText(phone, text);
}


function buildClient() {
  console.log('[WA] sessionId=%s  dataPath=%s', SESSION_ID, DATA_PATH);
  return new Client({
    authStrategy: new LocalAuth({ clientId: SESSION_ID, dataPath: DATA_PATH }),
    webVersionCache: {
      type: 'remote',
      remotePath: 'https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/{version}.html',
      strict: false,
    },
    puppeteer: {
      headless: HEADLESS,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    },
  });
}

async function init() {
  if (state.initializing || state.ready) return;
  state.initializing = true;
  state.client = buildClient();

  state.client.on('qr', (qr) => { state.lastQR = qr; console.log('📱 QR siap. Buka http://localhost:%s/qr.png', PORT); });
  state.client.on('authenticated', () => console.log('🔐 authenticated'));
  state.client.on('auth_failure', (m) => { state.lastError = m; console.error('❌ auth_failure:', m); });
  state.client.on('loading_screen', (p, m) => console.log('⏳ loading:', p, m));
  state.client.on('change_state', (s) => console.log('🔄 state:', s));
  state.client.on('ready', async () => { state.ready = true; state.lastQR = null; console.log('✅ WA READY (service).'); });
  state.client.on('disconnected', async (reason) => {
    console.warn('🔌 disconnected:', reason);
    state.ready = false;
    try { await state.client.destroy(); } catch {}
    setTimeout(init, 3000);
  });

  console.log('🚀 Init WA service...');
  try { await state.client.initialize(); }
  catch (e) { state.lastError = e?.message || String(e); console.error('❌ init error:', state.lastError); setTimeout(init, 5000); }
  finally { state.initializing = false; }
}

const app = express();
app.use(bodyParser.json());

// Optional: proteksi internal token (aktifkan bila diset)
function verifyInternalToken(req, res, next) {
  const expected = process.env.NOTIFY_INTERNAL_TOKEN || '';
  const got = req.header('X-Internal-Token') || '';
  if (expected && got !== expected) return res.status(401).json({ ok: false, error: 'Unauthorized' });
  next();
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, ready: state.ready, initializing: state.initializing, lastError: state.lastError || null });
});
app.get('/status', (_req, res) => {
  res.json({ ok: true, ready: state.ready, initializing: state.initializing, hasQR: !!state.lastQR, lastError: state.lastError || null });
});
app.get('/qr.png', async (_req, res) => {
  if (!state.lastQR) return res.status(404).send('No QR yet');
  const png = await qrcode.toBuffer(state.lastQR);
  res.setHeader('Content-Type', 'image/png');
  res.send(png);
});

app.post('/send-otp', verifyInternalToken, async (req, res) => {
  try {
    const { phone, otp } = req.body || {};
    if (!phone || !otp) return res.status(400).json({ ok: false, error: 'phone & otp required' });
    const out = await sendOTP(phone, otp);
    if (!out.success && out.error === 'not_ready') return res.status(503).json({ ok: false, error: 'not_ready' });
    return res.json({ ok: out.success, messageId: out.messageId, error: out.error || null });
  } catch (e) { return res.status(500).json({ ok: false, error: e?.message || String(e) }); }
});

// kirim link pembayaran saat checkout
// app.post('/send-payment', verifyInternalToken, async (req, res) => {
//   try {
//     const { phone, invoiceUrl, total, orderId } = req.body || {};
//     if (!phone || !invoiceUrl) return res.status(400).json({ ok: false, error: 'phone & invoiceUrl required' });
//     if (!state.ready) return res.status(503).json({ ok: false, error: 'not_ready' });

//     const rupiah = (n) => new Intl.NumberFormat('id-ID').format(Number(n || 0));
//     const text =
//       `Halo! 👋\n` +
//       (orderId ? `Order ID: ${orderId}\n` : ``) +
//       (total ? `Total: Rp${rupiah(total)}\n\n` : `\n`) +
//       `Silakan bayar via link berikut:\n${invoiceUrl}\n\n` +
//       `Terima kasih 🙏`;
//     const msg = await state.client.sendMessage(normalizePhoneToChatId(phone), text);
//     return res.json({ ok: true, messageId: msg?.id?._serialized || null });
//   } catch (e) { console.error('send-payment error:', e); return res.status(500).json({ ok: false, error: String(e?.message || e) }); }
// });

app.post('/send-payment', verifyInternalToken, async (req, res) => {
  try {
    const {
      phone,
      invoiceUrl,
      total,
      orderId,
      items = [],            // [{ name, qty, price, subtotal }]
      app: appName = "O' Yum Cafe",         // optional: override full text kalau dikirim
    } = req.body || {};

    if (!phone || !invoiceUrl) {
      return res.status(400).json({ ok: false, error: 'phone & invoiceUrl required' });
    }
    if (!state.ready) return res.status(503).json({ ok: false, error: 'not_ready' });

    const rupiah = (n) => new Intl.NumberFormat('id-ID').format(Number(n || 0));

    // Bangun list ringkasan item
    const list = (Array.isArray(items) && items.length > 0)
      ? items.map((it, i) => {
          const idx = i + 1;
          const qty = Number(it.qty ?? 1);
          const price = Number(it.price ?? 0);
          const name = String(it.name ?? it.title ?? `Item ${idx}`);
          const subtotal = Number(it.subtotal ?? price * qty);
          return `${idx}. ${name} x${qty} — Rp ${rupiah(subtotal)}`;
        }).join('\n')
      : '—';

    const defaultText =
      `🛒 *Checkout Berhasil!*\n` +
      `────────────────────\n` +
      `Terima kasih sudah memesan di *${appName}*. Kami sudah menyiapkan detail *Checkout* kamu:\n\n` +
      `🧾 *Nomor Pesanan:* ${orderId ?? '—'}\n` +
      `🟡 *Status:* *Menunggu Pembayaran*\n\n` +
      `────────────────────\n` +
      `*Ringkasan Pesanan*\n` +
      `${list}\n` +
      `💰 *Total yang harus dibayar:* Rp ${rupiah(total)}\n` +
      `────────────────────\n\n` +
      `Silakan selesaikan pembayaran melalui tautan berikut:\n` +
      `🔗 ${invoiceUrl}\n\n` +
      `Terima kasih telah berbelanja di *${appName}* ☕️\n` +
      `_Semoga harimu menyenangkan!_ 💚`;

    const text = (typeof messageText === 'string' && messageText.trim())
      ? messageText.trim()
      : defaultText;

    const msg = await state.client.sendMessage(normalizePhoneToChatId(phone), text);
    return res.json({ ok: true, messageId: msg?.id?._serialized || null });
  } catch (e) {
    console.error('send-payment error:', e);
    return res.status(500).json({ ok: false, error: String(e?.message || e) });
  }
});



// ✅ konfirmasi pembayaran LUNAS
app.post('/send-payment-confirmation', verifyInternalToken, async (req, res) => {
  try {
    const { phone, orderId, amount } = req.body || {};
    if (!phone) return res.status(400).json({ ok: false, error: 'phone required' });
    if (!state.ready) return res.status(503).json({ ok: false, error: 'not_ready' });
const paidAt = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
    const rupiah = (n) => new Intl.NumberFormat('id-ID').format(Number(n || 0));
    const text =
      `🎉 *Pembayaran Berhasil* ✅\n` +
      `────────────────────\n` +
      `Terima kasih sudah memesan di *O' Yum Cafe*. Kami sudah menerima pembayaran kamu:\n\n`+
    `🧾 *Nomor Pesanan:* ${orderId ?? '—'}\n`+
    `💰 *Total yang harus dibayar:* Rp${rupiah(amount ?? 0)}\n`+
    `📅 *Pembayaran Dilakukan:* ${paidAt}\n`+
    `🟡 *Status:* *Lunas*\n`+
    `────────────────────\n\n` +
      `Terima kasih telah berbelanja di *O' Yum Cafe* ☕️\n` +
    `_Semoga harimu menyenangkan!_ 💚`

    const msg = await state.client.sendMessage(normalizePhoneToChatId(phone), text);
    return res.json({ ok: true, messageId: msg?.id?._serialized || null });
  } catch (e) { console.error('send-payment-confirmation error:', e); return res.status(500).json({ ok: false, error: String(e?.message || e) }); }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🌐 WA Notifier running on http://localhost:${PORT}`);
  console.log('• Status  : GET /status  | GET /health');
  console.log('• QR PNG  : GET /qr.png  (scan dari HP WhatsApp)');
  console.log('• Send OTP: POST /send-otp { phone, otp }');
  console.log('• Paid OK : POST /send-payment-confirmation { phone, orderId, amount }');
  init();
});
