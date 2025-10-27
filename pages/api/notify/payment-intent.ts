
import type { NextApiRequest, NextApiResponse } from 'next';

async function postWithRetry(url: string, body: any, headers: Record<string, string>) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 8000); // 8s timeout
      const r = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(t);

      const data = await r.json().catch(() => ({} as any));
      // kalau WA belum ready, tunggu sedikit lalu retry
      if (r.status === 503 && (data?.error === 'not_ready' || data?.error === 'WhatsApp client not ready')) {
        await new Promise((s) => setTimeout(s, 2000));
        continue;
      }
      return { ok: r.ok && data?.ok === true, data, status: r.status };
    } catch (e) {
      // jaringan fail → coba sekali lagi
      if (attempt === 2) throw e;
      await new Promise((s) => setTimeout(s, 1500));
    }
  }
  return { ok: false, data: null, status: 500 };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // if (req.method !== 'POST') return res.status(405).end();
if (req.method !== 'POST') {
  return res.status(405).json({ ok: false, error: 'method_not_allowed' });
}
  try {
    const {
      phone,
      invoiceUrl,
      total,
      orderId,
      items = [],
      app = "O' Yum Cafe" // opsional: ikutkan agar server pakai nama app ini
    } = (req.body || {}) as {
      phone?: string;
      invoiceUrl?: string;
      total?: number;
      orderId?: string;
      items?: Array<{ name?: string; qty?: number; price?: number; subtotal?: number; }>;
      messageText?: string;
      app?: string;
    };

    if (!phone || !invoiceUrl) {
      return res.status(400).json({ ok: false, error: 'phone & invoiceUrl required' });
    }

    const base = (process.env.NOTIFY_SERVER_URL || '').replace(/\/+$/, '');
    if (!base) {
      console.warn('⚠️ NOTIFY_SERVER_URL empty; skip notify');
      return res.status(200).json({ ok: true, warning: 'notify-server url empty' });
    }

    const notifyUrl = `${base}/send-payment`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (process.env.NOTIFY_INTERNAL_TOKEN) {
      headers['X-Internal-Token'] = process.env.NOTIFY_INTERNAL_TOKEN;
    }

    const result = await postWithRetry(
      notifyUrl,
      { phone, invoiceUrl, total, orderId, items, app },
      headers
    );

    if (!result.ok) {
      // umumnya TIDAK fatal agar checkout tetap lanjut
      console.warn('notify-server failed', { status: result.status, data: result.data });
      return res.status(200).json({ ok: true, warning: 'notify-server failed' });
    }

    return res.json({ ok: true });
  } catch (e: any) {
    // tidak perlu gagalkan flow utama
    return res.status(200).json({ ok: true, warning: e?.message || String(e) });
  }
}
