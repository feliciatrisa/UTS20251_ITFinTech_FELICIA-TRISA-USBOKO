import type { NextApiRequest, NextApiResponse } from "next";
import { dbConnect } from "../../../lib/mongodb";
import Checkout from "../../../models/Checkout";

// tipe data checkout saat di-lean dengan user data
type CheckoutLean = {
  _id: string;
  email?: string;
  items: { productId: string; name: string; price: number; qty: number }[];
  total: number;
  status: "PENDING" | "LUNAS";
  invoiceId?: string;
  paymentLink?: string;
  userId: {
    _id: string;
    phone: string;
  };
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  await dbConnect();

  // pastikan id = string
  const q = req.query as { id?: string | string[] };
  const id = Array.isArray(q.id) ? q.id[0] : q.id;
  if (!id) return res.status(400).json({ error: "missing id" });

  // populate userId untuk mendapatkan nomor telepon
  const data = await Checkout.findById(id)
    .populate('userId', 'phone')
    .lean<CheckoutLean>();
  if (!data) return res.status(404).json({ error: "Not found" });

  return res.json({ 
    status: data.status, 
    data,
    phone: data.userId?.phone, // tambahkan phone number di response
    amount: data.total // tambahkan amount untuk WhatsApp notification
  });
}
