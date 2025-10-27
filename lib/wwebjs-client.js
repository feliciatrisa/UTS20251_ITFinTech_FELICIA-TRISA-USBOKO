
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

const HEADLESS = String(process.env.WW_HEADLESS || 'true') === 'true';
const SESSION_ID = process.env.WW_SESSION_ID || 'whatsapp-session';

const g = globalThis;
if (!g.__WWEBJS_SINGLETON__) {
  g.__WWEBJS_SINGLETON__ = {
    client: null,
    initializing: false,
    ready: false,
    readyPromise: null,
    readyResolve: null,
    lastQR: null,        // <-- simpan QR string
    lastError: null,
  };
}
const state = g.__WWEBJS_SINGLETON__;

function getStatus() {
  return {
    ready: !!state.ready,
    initializing: !!state.initializing,
    hasQR: !!state.lastQR,
    lastError: state.lastError || null,
  };
}
function getLastQR() {
  return state.lastQR || null;
}

module.exports = {
  initialize,
  waitForReady,
  sendMessage,
  sendOTP,
  sendPaymentConfirmation,
  getStatus,    // <--
  getLastQR,    // <--
};



function attachEvents(client) {
  client.on('qr', (qr) => {
    state.lastQR = qr; // <-- simpan
    if (!state.ready) {
      console.log('📱 Scan QR untuk login:\n');
      qrcode.generate(qr, { small: true });
      console.log('\nBuka WhatsApp > Linked Devices > Link a Device.\n');
    }
  });

  client.on('loading_screen', (p, m) => console.log('⏳ loading:', p, m));
  client.on('change_state', (s) => console.log('🔄 state:', s));
  client.on('authenticated', () => console.log('🔐 authenticated.'));
  client.on('auth_failure', (m) => { state.lastError = m; console.error('❌ auth failure:', m); });

  client.on('ready', async () => {
    state.ready = true;
    state.lastQR = null; // QR tidak berlaku lagi
    console.log('✅ WA Client READY!');
    if (state.readyResolve) state.readyResolve(true);
    try {
      const me = client.info?.wid?._serialized;
      if (me && String(process.env.WW_TEST_MESSAGE || 'false') === 'true') {
        await client.sendMessage(me, '🎉 WhatsApp Notifier aktif.');
        console.log('✅ Test message terkirim.');
      }
    } catch (e) {
      console.warn('⚠️ Gagal kirim test message:', e?.message || e);
    }
  });

  client.on('disconnected', async (reason) => {
    console.warn('🔌 disconnected:', reason);
    state.ready = false;
    try { await client.destroy(); } catch {}
    setTimeout(() => initialize(), 3000);
  });
}

async function initialize() {
  if (state.ready) return;
  if (state.initializing) return state.readyPromise;
  state.initializing = true;
  state.readyPromise = new Promise((res) => (state.readyResolve = res));

  if (!state.client) {
    state.client = buildClient();
    attachEvents(state.client);
  }

  console.log('🚀 Initializing WhatsApp Web service (singleton)...');
  try {
    await state.client.initialize();
  } catch (e) {
    state.lastError = e?.message || String(e);
    console.error('❌ initialize error:', state.lastError);
    state.initializing = false;
    setTimeout(initialize, 5000);
  } finally {
    state.initializing = false;
  }
  return state.readyPromise;
}

async function waitForReady(timeoutMs = 15000) {
  if (state.ready) return true;
  const p = state.readyPromise || initialize();
  if (timeoutMs <= 0) return state.ready;
  return await Promise.race([ p, new Promise((res) => setTimeout(() => res(false), timeoutMs)) ]);
}

function normalizePhoneToChatId(input) {
  if (!input) throw new Error('phone required');
  let p = String(input).trim().replace(/[^\d]/g, '');
  if (p.startsWith('0')) p = '62' + p.slice(1);
  if (p.length < 8) throw new Error('invalid phone');
  return `${p}@c.us`;
}

async function sendMessage(phone, message) {
  if (!state.ready) throw new Error('WA not ready');
  const chatId = normalizePhoneToChatId(phone);
  const msg = await state.client.sendMessage(chatId, message);
  return { success: true, messageId: msg?.id?._serialized };
}

async function sendOTP(phone, otp) {
  const text =
    `🔐 *Kode OTP Anda*\n\n` +
    `Kode: *${otp}*\n` +
    `Berlaku 5 menit. Jangan bagikan kode ini.`;
  return sendMessage(phone, text);
}

async function sendPaymentConfirmation(phone, orderId, amount, invoiceId) {
  const amt = new Intl.NumberFormat('id-ID').format(amount || 0);
  const ts = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
  const parts = [
    '🎉 *PEMBAYARAN BERHASIL!*',
    `📄 *Order ID:* ${orderId}`,
    invoiceId ? `🧾 *Invoice:* ${invoiceId}` : null,
    `💰 *Jumlah:* Rp ${amt}`,
    `📅 *Tanggal:* ${ts}`,
    '',
    'Terima kasih! Pesanan Anda akan diproses.',
  ].filter(Boolean);
  return sendMessage(phone, parts.join('\n'));
}

