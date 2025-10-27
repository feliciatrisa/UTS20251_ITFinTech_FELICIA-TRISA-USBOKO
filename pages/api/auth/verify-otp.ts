// import type { NextApiRequest, NextApiResponse } from "next";
// import jwt from "jsonwebtoken";
// import User from "../../../models/User";
// import { dbConnect } from "../../../lib/mongodb";

// export default async function handler(
//   req: NextApiRequest,
//   res: NextApiResponse
// ) {
//   if (req.method !== "POST") {
//     return res.status(405).json({ message: "Method not allowed" });
//   }

//   try {
//     await dbConnect();

//     const { userId, otp } = req.body;

//     // Validate input
//     if (!userId || !otp) {
//       return res.status(400).json({ 
//         message: "User ID dan OTP harus diisi" 
//       });
//     }

//     // Find user
//     const user = await User.findById(userId);
//     if (!user) {
//       return res.status(404).json({ 
//         message: "User tidak ditemukan" 
//       });
//     }

//     // Check if OTP exists and not expired
//     if (!user.otp || !user.otpExpiry) {
//       return res.status(400).json({ 
//         message: "OTP tidak valid atau sudah kedaluwarsa" 
//       });
//     }

//     // Check if OTP is expired
//     if (new Date() > user.otpExpiry) {
//       return res.status(400).json({ 
//         message: "OTP sudah kedaluwarsa. Silakan login ulang." 
//       });
//     }

//     // Verify OTP
//     if (user.otp !== otp) {
//       return res.status(400).json({ 
//         message: "OTP tidak valid" 
//       });
//     }

//     // Clear OTP and mark as verified
//     await User.findByIdAndUpdate(userId, {
//       otp: null,
//       otpExpiry: null,
//       isVerified: true
//     });

//     // Generate JWT token
//     const token = jwt.sign(
//       { 
//         userId: user._id, 
//         phone: user.phone, 
//         role: user.role 
//       },
//       process.env.JWT_SECRET || "fallback-secret",
//       { expiresIn: "7d" }
//     );

//     res.status(200).json({
//       message: "Verifikasi OTP berhasil",
//       token,
//       user: {
//         id: user._id,
//         phone: user.phone,
//         role: user.role
//       }
//     });
//   } catch (error) {
//     console.error("OTP verification error:", error);
//     res.status(500).json({ message: "Terjadi kesalahan server" });
//   }
// }


// pages/api/auth/verify-otp.ts
import type { NextApiRequest, NextApiResponse } from "next";
import jwt from "jsonwebtoken";
import { dbConnect } from "../../../lib/mongodb";
import { verifyAndConsumeOTP } from "../../../lib/otp-store";
import User from "../../../models/User";

export const config = { api: { bodyParser: true } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();

  try {
    await dbConnect();

    const { userId, otp } = (req.body || {}) as { userId?: string; otp?: string };
    if (!userId || !otp) {
      return res.status(400).json({ message: "userId & otp wajib" });
    }

    const ok = await verifyAndConsumeOTP(userId, otp);
    if (!ok) return res.status(400).json({ message: "OTP salah atau kadaluarsa" });

    const user = await User.findByIdAndUpdate(userId, { isVerified: true }, { new: true });
    if (!user) return res.status(404).json({ message: "User tidak ditemukan" });

    const token =
      (typeof (user as any).createJWT === "function")
        ? (user as any).createJWT()
        : jwt.sign(
            { userId: user._id, phone: user.phone, role: user.role },
            process.env.JWT_SECRET || "fallback-secret",
            { expiresIn: "7d" }
          );

    return res.status(200).json({ token, user: { id: user._id, phone: user.phone, name: user.name } });
  } catch (err: any) {
    console.error("verify-otp error:", err);
    return res.status(500).json({ message: "Terjadi kesalahan server" });
  }
}

