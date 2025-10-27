
// import type { NextApiResponse } from "next";
// import { withAuth, AuthenticatedRequest } from "../../../lib/auth";
// import { dbConnect } from "../../../lib/mongodb";

// async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
//   if (req.method !== "GET") return res.status(405).json({ message: "Method not allowed" });

//   try {
//     await dbConnect(); // aman
//     return res.status(200).json({
//       user: {
//         userId: req.user!.userId,
//         phone: req.user!.phone,
//         role: req.user!.role,
//       },
//     });
//   } catch (error) {
//     console.error("Token verification error:", error);
//     return res.status(500).json({ message: "Terjadi kesalahan server" });
//   }
// }

// export default withAuth(handler);


// pages/api/auth/verify.ts
import type { NextApiResponse } from "next";
import { withAuth, AuthenticatedRequest } from "../../../lib/auth";
import { dbConnect } from "../../../lib/mongodb";

async function handler(req: AuthenticatedRequest, res: NextApiResponse) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "GET") {
    return res.status(405).json({ message: "Method not allowed" });
  }

  try {
    await dbConnect();
    return res.status(200).json({
      user: {
        userId: req.user!.userId,
        phone: req.user!.phone,
        role: req.user!.role,
      },
    });
  } catch (error) {
    console.error("Token verification error:", error);
    return res.status(500).json({ message: "Terjadi kesalahan server" });
  }
}

export default withAuth(handler);
