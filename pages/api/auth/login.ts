// // import type { NextApiRequest, NextApiResponse } from "next";
// // import bcrypt from "bcryptjs";
// // import jwt from "jsonwebtoken";
// // import User from "../../../models/User";
// // import { dbConnect } from "../../../lib/mongodb";
// // import { whatsappService } from "../../../lib/whatsapp";

// // // Generate random 6-digit OTP
// // function generateOTP(): string {
// //   return Math.floor(100000 + Math.random() * 900000).toString();
// // }

// // export default async function handler(
// //   req: NextApiRequest,
// //   res: NextApiResponse
// // ) {
// //   if (req.method !== "POST") {
// //     return res.status(405).json({ message: "Method not allowed" });
// //   }

// //   try {
// //     await dbConnect();

// //     const { phone, password, isAdmin } = req.body;

// //     // Validate input
// //     if (!phone || !password) {
// //       return res.status(400).json({ 
// //         message: "Nomor telepon dan password harus diisi" 
// //       });
// //     }

// //     // Find user
// //     const user = await User.findOne({ phone });
// //     if (!user) {
// //       return res.status(401).json({ 
// //         message: "Nomor telepon atau password salah" 
// //       });
// //     }

// //     // Verify password
// //     const isPasswordValid = await bcrypt.compare(password, user.password);
// //     if (!isPasswordValid) {
// //       return res.status(401).json({ 
// //         message: "Nomor telepon atau password salah" 
// //       });
// //     }

// //     // Check if admin login is requested but user is not admin
// //     if (isAdmin && user.role !== "admin") {
// //       return res.status(403).json({ message: "Access denied. Admin privileges required." });
// //     }

// //     // If admin, login directly
// //     if (user.role === "admin") {
// //       const token = jwt.sign(
// //         { 
// //           userId: user._id, 
// //           phone: user.phone, 
// //           role: user.role 
// //         },
// //         process.env.JWT_SECRET || "fallback-secret",
// //         { expiresIn: "7d" }
// //       );

// //       return res.status(200).json({
// //         message: "Login admin berhasil",
// //         token,
// //         user: {
// //           id: user._id,
// //           phone: user.phone,
// //           role: user.role
// //         },
// //         redirectTo: "/admin/dashboard"
// //       });
// //     }

// //     // For regular users, generate OTP
// //     const otp = generateOTP();
// //     const otpExpiry = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

// //     // Update user with OTP
// //     await User.findByIdAndUpdate(user._id, {
// //       otp,
// //       otpExpiry
// //     });

// //     // Send OTP via WhatsApp
// //     const whatsappResult = await whatsappService.sendOTP(phone, otp);
    
// //     if (!whatsappResult.success) {
// //       console.error('Failed to send WhatsApp OTP:', whatsappResult.error);
      
// //       // // Return specific error message to user
// //       // return res.status(400).json({
// //       //   message: `Gagal mengirim OTP: ${whatsappResult.error}`,
// //       //   error: "otp_send_failed",
// //       //   fallbackMessage: "Silakan coba lagi nanti atau hubungi customer service untuk bantuan."
// //       // });
// //     }

// //     console.log(`OTP for ${phone}: ${otp}`); // For development

// //     res.status(200).json({
// //       message: "OTP telah dikirim ke WhatsApp Anda",
// //       requiresOTP: true,
// //       userId: user._id
// //     });
// //   } catch (error) {
// //     console.error("Login error:", error);
// //     res.status(500).json({ message: "Terjadi kesalahan server" });
// //   }
// // }

// import type { NextApiRequest, NextApiResponse } from "next";
// import bcrypt from "bcryptjs";
// import jwt from "jsonwebtoken";
// import User from "../../../models/User";
// import { dbConnect } from "../../../lib/mongodb";
// import { whatsappService } from "../../../lib/whatsapp";

// // WAJIB: gunakan Node runtime (bukan Edge) karena puppeteer/wwebjs butuh Node.
// export const config = {
//   api: { bodyParser: true },
//   runtime: "nodejs",
// };

// function generateOTP(): string {
//   return Math.floor(100000 + Math.random() * 900000).toString();
// }

// export default async function handler(req: NextApiRequest, res: NextApiResponse) {
//   if (req.method !== "POST") return res.status(405).json({ message: "Method not allowed" });

//   try {
//     await dbConnect();

//     const { phone, password, isAdmin } = req.body || {};
//     if (!phone || !password) {
//       return res.status(400).json({ message: "Nomor telepon dan password harus diisi" });
//     }

//     const user = await User.findOne({ phone });
//     if (!user) {
//       return res.status(401).json({ message: "Nomor telepon atau password salah" });
//     }

//     const isPasswordValid = await bcrypt.compare(password, user.password);
//     if (!isPasswordValid) {
//       return res.status(401).json({ message: "Nomor telepon atau password salah" });
//     }

//     // Admin-only check
//     if (isAdmin && user.role !== "admin") {
//       return res.status(403).json({ message: "Access denied. Admin privileges required." });
//     }

//     // Admin login langsung
//     if (user.role === "admin") {
//       const token = jwt.sign(
//         { userId: user._id, phone: user.phone, role: user.role },
//         process.env.JWT_SECRET || "fallback-secret",
//         { expiresIn: "7d" }
//       );

//       return res.status(200).json({
//         message: "Login admin berhasil",
//         token,
//         user: { id: user._id, phone: user.phone, role: user.role },
//         redirectTo: "/admin/dashboard",
//       });
//     }

//     // User biasa → OTP
//     const otp = generateOTP();
//     const otpExpiry = new Date(Date.now() + 5 * 60 * 1000); // 5 menit

//     await User.findByIdAndUpdate(user._id, { otp, otpExpiry });

// // const sent = await whatsappService.sendOTP(phone, otp);

// // if (!sent.success) {
// //   console.error("[login] Gagal kirim OTP WA:", sent.error);
// //   const notReady =
// //     (sent.error || "").toLowerCase().includes("belum siap") ||
// //     (sent.error || "").toLowerCase().includes("not ready");

// //   return res.status(200).json({
// //     message: notReady
// //       ? "OTP akan dikirim segera setelah WhatsApp siap"
// //       : "Gagal mengirim OTP via WhatsApp. Coba lagi nanti.",
// //     requiresOTP: true,
// //     userId: user._id,
// //     waReady: !notReady,
// //     waError: sent.error,
// //   });
// // }

// // // sukses
// // if (process.env.NODE_ENV !== "production") {
// //   console.log(`[DEV] OTP for ${phone}: ${otp}`);
// // }

// // return res.status(200).json({
// //   message: "OTP telah dikirim ke WhatsApp Anda",
// //   requiresOTP: true,
// //   userId: user._id,
// //   waReady: true,
// // });

// const NOTIFIER_URL = process.env.NOTIFIER_URL || 'http://localhost:3001';

// async function sendOtpViaService(phone: string, otp: string) {
//   const r = await fetch(`${NOTIFIER_URL}/send-otp`, {
//     method: 'POST',
//     headers: { 'Content-Type': 'application/json' },
//     body: JSON.stringify({ phone, otp }),
//   });

//   // aman-parse JSON
//   const text = await r.text();
//   const data = text ? JSON.parse(text) : {};
//   return { ok: !!data.ok, error: data.error || null };
// }


//   } catch (error) {
//     console.error("Login error:", error);
//     return res.status(500).json({ message: "Terjadi kesalahan server" });
//   }
// }


// pages/api/auth/login.ts
import type { NextApiRequest, NextApiResponse } from "next";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { dbConnect } from "../../../lib/mongodb";
import User from "../../../models/User";
import { sendOtpViaNotify } from "../../../lib/notify";
import { createOTP, hashOTPForUser, storeOTPForUser } from "../../../lib/otp-store";

export const config = { api: { bodyParser: true } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();

  try {
    await dbConnect();

    const { phone, password, isAdmin } = (req.body || {}) as {
      phone?: string; password?: string; isAdmin?: boolean;
    };

    if (!phone || !password) {
      return res.status(400).json({ message: "Nomor telepon dan password harus diisi" });
    }

    const user = await User.findOne({ phone });
    if (!user) {
      return res.status(401).json({ message: "Nomor/Password salah" });
    }

    // Fallback: jika model tidak punya comparePassword, gunakan bcrypt.compare langsung
    const passwordHash: string | undefined = (user as any).password;
    const hasCompare = typeof (user as any).comparePassword === "function";
    const isPasswordValid = hasCompare
      ? await (user as any).comparePassword(password)
      : (passwordHash ? await bcrypt.compare(password, passwordHash) : false);

    if (!isPasswordValid) {
      return res.status(401).json({ message: "Nomor/Password salah" });
    }

    // AdminOnly?
    if (isAdmin && user.role !== "admin") {
      return res.status(403).json({ message: "Bukan admin" });
    }

    // Helper token fallback
    const signToken = () =>
      (typeof (user as any).createJWT === "function")
        ? (user as any).createJWT()
        : jwt.sign(
            { userId: user._id, phone: user.phone, role: user.role },
            process.env.JWT_SECRET || "fallback-secret",
            { expiresIn: "7d" }
          );

    // Admin → login langsung
    if (user.role === "admin") {
      const token = signToken();
      return res.status(200).json({
        message: "Login admin berhasil",
        token,
        user: { id: user._id, phone: user.phone, role: user.role },
        redirectTo: "/admin/dashboard",
      });
    }

    // User biasa → kirim OTP
    const otp = createOTP(6);
    const hash = hashOTPForUser(String(user._id), otp);
    await storeOTPForUser(String(user._id), hash, 5 * 60, 5); // TTL 5 menit, max 5 kali coba

    try {
      await sendOtpViaNotify(user.phone, otp);
    } catch (e: any) {
      console.warn("[login] send-otp error:", e?.message || String(e));
      // tetap lanjut; FE akan menunggu OTP
    }

    return res.status(200).json({ requiresOTP: true, userId: String(user._id) });
  } catch (err: any) {
    console.error("Login error:", err);
    return res.status(500).json({ message: "Terjadi kesalahan server" });
  }
}

