import type { NextApiRequest, NextApiResponse } from "next";
import { whatsappService } from "../../../lib/whatsapp";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { phone, message } = req.body;

    if (!phone || !message) {
      return res.status(400).json({ 
        error: 'Phone number and message are required' 
      });
    }

    console.log('📱 WhatsApp API called with:', { 
      phone, 
      message: message.substring(0, 50) + '...',
      environment: process.env.NODE_ENV,
      baseUrl: process.env.NEXT_PUBLIC_BASE_URL
    });

    // Send WhatsApp message using the existing whatsapp service
    const result = await whatsappService.sendMessage(phone, message);

    console.log('📱 WhatsApp service result:', result);

    if (result.success) {
      console.log('✅ WhatsApp message sent successfully:', result.messageId);
      return res.status(200).json({ 
        success: true, 
        messageId: result.messageId 
      });
    } else {
      console.error('❌ Failed to send WhatsApp message:', result.error);
      return res.status(500).json({ 
        success: false, 
        error: result.error 
      });
    }

  } catch (error) {
    console.error('❌ WhatsApp API error:', error);
    return res.status(500).json({ 
      success: false, 
      error: 'Internal server error',
      details: error instanceof Error ? error.message : String(error)
    });
  }
}