import type { NextApiRequest, NextApiResponse } from "next";
import { dbConnect } from "../../../lib/mongodb";
import Checkout from "../../../models/Checkout";
import Payment from "../../../models/Payment";
import User from "../../../models/User";
import { whatsappService } from "../../../lib/whatsapp";

export const config = { api: { bodyParser: true } };

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}
function pickStr(o: Record<string, unknown>, k: string): string | undefined {
  const v = o[k]; return typeof v === "string" ? v : undefined;
}
function pickNum(o: Record<string, unknown>, k: string): number | undefined {
  const v = o[k]; return typeof v === "number" ? v : undefined;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  console.log('🔔 Xendit webhook called!', req.method);
  
  if (req.method !== "POST") return res.status(405).end();
  await dbConnect();

  // verifikasi token callback
  const expected = process.env.XENDIT_CALLBACK_TOKEN;
  const hdr = req.headers["x-callback-token"];
  const token = Array.isArray(hdr) ? hdr[0] : hdr;
  if (!expected || token !== expected) return res.status(401).json({ ok:false, error: "invalid_token" });
  console.log('🔐 Token validation:', { expected: !!expected, received: !!token, match: token === expected });
  console.log('🔐 Token validation: expected set?', !!expected, 'received?', !!token, 'match?', token === expected);

  
  if (!expected || token !== expected) return res.status(401).json({ ok: false, error: "invalid_token" });

  if (!isObj(req.body)) return res.status(400).json({ ok: false, error: "invalid_body" });
  const root = req.body;
  const data = isObj(root.data) ? root.data : undefined;

  // normalisasi status & field
  const status = pickStr(root, "status") ?? pickStr(root, "event") ?? (data && pickStr(data, "status"));
  const isPaid = status === "PAID" || status === "invoice.paid";

  try {
    console.log('💰 Processing payment webhook...');
    
    if (isPaid) {
      console.log('✅ Payment confirmed as PAID');
      process.stdout.write('✅ Payment confirmed as PAID');
      
      const invoiceId = pickStr(root, "id") ?? (data && pickStr(data, "id"));
      const externalId = pickStr(root, "external_id") ?? (data && pickStr(data, "external_id"));
      const amount = pickNum(root, "amount") ?? (data && pickNum(data, "amount"));
      
      // Extract phone number from metadata
      const metadata = isObj(root.metadata) ? root.metadata : (data && isObj(data.metadata) ? data.metadata : undefined);
      const phoneFromMetadata = metadata ? pickStr(metadata, "phone_number") : undefined;
      process.stdout.write(`📞 Phone from metadata: ${phoneFromMetadata || 'none'}\n`);
      console.log('📋 Payment details:', { invoiceId, externalId, amount, phoneFromMetadata });

      // Update checkout status
      const where = externalId ? { _id: externalId } : invoiceId ? { invoiceId } : null;
      const updatedCheckout = where
        ? await Checkout.findOneAndUpdate(where, { status: "LUNAS" }, { new: true }).populate('userId')
        : null;

      // Create payment record
      await Payment.create({
        invoiceId: invoiceId ?? "(unknown)",
        amount,
        status: "PAID",
        paidAt: new Date(),
        raw: root
      });

      // Send WhatsApp n
        try {
          // Try to use phone from Xendit metadata first, then fallback to database
          let phone = phoneFromMetadata;
          process.stdout.write(`📞 Phone from metadata: ${phone || 'none'}\n`);
          if (!phone) {
            console.log('📞 No phone in metadata, trying database lookup...');
            const userDoc = (updatedCheckout as any).userId?.phone
              ? (updatedCheckout as any).userId
              : await User.findById(updatedCheckout.userId);
            phone = userDoc?.phone;
          } else {
            console.log('📞 Using phone from Xendit metadata:', phone);
          }

          if (!phone) {
            console.log('❌ No phone found in metadata or database');
          } else {
            const orderId = String(updatedCheckout._id);
            const nominal = amount || updatedCheckout.total;
            console.log('📲 Sending WhatsApp payment confirmation to:', phone);
            const resp = await whatsappService.sendPaymentConfirmation(
              phone, orderId, nominal, invoiceId
            );
            console.log('📲 WhatsApp payment resp:', resp);
          }
        } catch (err: any) {
          console.error('❌ WhatsApp error:', { code: err?.code, status: err?.status, message: err?.message });
        }
    }
    return res.json({ ok: true });
  } catch (error) {
    console.error('❌ Webhook error:', error);
    console.error('Error details:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      body: req.body
    });
    return res.status(500).json({ 
      ok: false, 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
  }
}
