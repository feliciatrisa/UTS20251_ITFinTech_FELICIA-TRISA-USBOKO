// WhatsApp Service using Twilio
import { Twilio } from 'twilio';

export interface WhatsAppConfig {
  accountSid?: string;
  authToken?: string;
  fromNumber?: string;
}

export interface SendOTPResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

class WhatsAppService {
  private config: WhatsAppConfig;
  private client: Twilio | null = null;

  constructor(config: WhatsAppConfig = {}) {
    this.config = {
      accountSid: process.env.TWILIO_ACCOUNT_SID || config.accountSid,
      authToken: process.env.TWILIO_AUTH_TOKEN || config.authToken,
      fromNumber: process.env.TWILIO_WHATSAPP_FROM || config.fromNumber || 'whatsapp:+14155238886', // Twilio Sandbox number
    };

    // Initialize Twilio client if credentials are available
    if (this.config.accountSid && this.config.authToken) {
      this.client = new Twilio(this.config.accountSid, this.config.authToken);
    }
  }

  /**
   * Send OTP via WhatsApp using Twilio
   * @param phoneNumber - Phone number in international format (e.g., 6281234567890)
   * @param otp - 6-digit OTP code
   * @returns Promise<SendOTPResult>
   */
  async sendOTP(phoneNumber: string, otp: string): Promise<SendOTPResult> {
    try {
      // Format phone number (remove leading 0 and add 62 for Indonesia)
      const formattedPhone = this.formatPhoneNumber(phoneNumber);
      
      // Create OTP message
      const message = this.createOTPMessage(otp);

      // Log in development mode
      if (process.env.NODE_ENV === 'development') {
        console.log(`[WhatsApp OTP] Sending to ${formattedPhone}: ${otp}`);
        console.log(`[WhatsApp OTP] Message: ${message}`);
      }

      // Production implementation with Twilio
      if (!this.client) {
        console.error('Twilio client not initialized. Check your credentials.');
        return {
          success: false,
          error: 'WhatsApp service not configured'
        };
      }

      const twilioMessage = await this.client.messages.create({
        body: message,
        from: `whatsapp:${this.config.fromNumber!}`,
        to: `whatsapp:+${formattedPhone}`
      });

      return {
        success: true,
        messageId: twilioMessage.sid
      };

    } catch (error: any) {
      console.error('WhatsApp OTP send error:', error);
      
      // Handle specific Twilio errors
      if (error.status && error.code) {
        switch (error.code) {
          case 63038:
            return {
              success: false,
              error: 'Daily message limit exceeded. Please try again tomorrow or contact support.'
            };
          case 63003:
            return {
              success: false,
              error: 'Account suspended. Please contact support.'
            };
          case 21211:
            return {
              success: false,
              error: 'Invalid phone number format.'
            };
          case 21408:
            return {
              success: false,
              error: 'Permission to send messages to this number is required.'
            };
          case 21610:
            return {
              success: false,
              error: 'Message cannot be sent to this number.'
            };
          case 30007:
            return {
              success: false,
              error: 'Message delivery failed. Please check the phone number.'
            };
          default:
            return {
              success: false,
              error: `WhatsApp service error (${error.code}): ${error.message || 'Unknown error'}`
            };
        }
      }
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Format phone number for WhatsApp API
   * Converts Indonesian phone numbers to international format
   */
  private formatPhoneNumber(phoneNumber: string): string {
    // Remove all non-digit characters
    let cleaned = phoneNumber.replace(/\D/g, '');
    
    // Handle Indonesian phone numbers
    if (cleaned.startsWith('0')) {
      // Remove leading 0 and add 62 (Indonesia country code)
      cleaned = '62' + cleaned.substring(1);
    } else if (!cleaned.startsWith('62')) {
      // If no country code, assume Indonesia
      cleaned = '62' + cleaned;
    }
    
    return cleaned;
  }

  /**
   * Create OTP message template
   */
  private createOTPMessage(otp: string): string {
    return `Kode OTP Anda adalah: *${otp}*\n\nKode ini berlaku selama 5 menit. Jangan bagikan kode ini kepada siapapun.\n\n- Otp Gateway System`;
  }

  /**
   * Create checkout notification message template
   */
  private createCheckoutMessage(items: any[], total: number, paymentLink?: string): string {
    let itemsList = '';
    items.forEach((item, index) => {
      itemsList += `${index + 1}. ${item.name} - Qty: ${item.qty} - Rp ${item.price.toLocaleString('id-ID')}\n`;
    });

    let message = `🛒 *Checkout Berhasil!*\n\nItem yang dibeli:\n${itemsList}\n💰 *Total: Rp ${total.toLocaleString('id-ID')}*\n\nTerima kasih telah berbelanja! Silakan lakukan pembayaran untuk menyelesaikan pesanan Anda.`;
    
    if (paymentLink) {
      message += `\n\n🔗 *Link Pembayaran:*\n${paymentLink}`;
    }
    
    message += `\n\n- Payment Gateway System`;
    
    return message;
  }

  /**
   * Create payment confirmation message template
   */
  private createPaymentMessage(orderId: string, amount: number, invoiceId?: string): string {
    let message = `🎉 *PEMBAYARAN BERHASIL!* ✅\n\n`;
    
    if (invoiceId) {
      message += `📄 *Invoice ID:* ${invoiceId}\n`;
    }
    
    message += `🆔 *Order ID:* ${orderId}\n`;
    message += `💰 *Jumlah Dibayar:* Rp ${amount.toLocaleString('id-ID')}\n`;
    message += `📅 *Tanggal:* ${new Date().toLocaleString('id-ID', { 
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: 'long', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })}\n\n`;
    message += `✨ *Terima kasih!* Pembayaran Anda telah berhasil diproses. Pesanan Anda akan segera diproses.\n\n`;
    message += `- Payment Gateway System`;
    
    return message;
  }

  /**
   * Validate phone number format
   */
  static isValidPhoneNumber(phoneNumber: string): boolean {
    // Basic validation for Indonesian phone numbers
    const cleaned = phoneNumber.replace(/\D/g, '');
    
    // Should be 10-13 digits for Indonesian numbers
    if (cleaned.length < 10 || cleaned.length > 13) {
      return false;
    }
    
    // Should start with 08 (local) or 628 (international)
    return cleaned.startsWith('08') || cleaned.startsWith('628');
  }

  /**
   * Send checkout notification via WhatsApp
   * @param phoneNumber - Phone number in international format
   * @param items - Array of checkout items
   * @param total - Total amount
   * @param paymentLink - Optional payment link from Xendit
   * @returns Promise<SendOTPResult>
   */
  async sendCheckoutNotification(phoneNumber: string, items: any[], total: number, paymentLink?: string): Promise<SendOTPResult> {
    try {
      const formattedPhone = this.formatPhoneNumber(phoneNumber);
      const message = this.createCheckoutMessage(items, total, paymentLink);

      if (process.env.NODE_ENV === 'development') {
        console.log(`[WhatsApp Checkout] Sending to ${formattedPhone}`);
        console.log(`[WhatsApp Checkout] Message: ${message}`);
      }

      if (!this.client) {
        return {
          success: false,
          error: 'WhatsApp service not configured'
        };
      }

      const twilioMessage = await this.client.messages.create({
        body: message,
        from: `whatsapp:${this.config.fromNumber!}`,
        to: `whatsapp:+${formattedPhone}`
      });

      return {
        success: true,
        messageId: twilioMessage.sid
      };

    } catch (error: any) {
      console.error('WhatsApp checkout notification error:', error);
      
      // Handle specific Twilio errors
      if (error.status && error.code) {
        switch (error.code) {
          case 63038:
            return {
              success: false,
              error: 'Daily message limit exceeded. Please try again tomorrow or contact support.'
            };
          case 63003:
            return {
              success: false,
              error: 'Account suspended. Please contact support.'
            };
          case 21211:
            return {
              success: false,
              error: 'Invalid phone number format.'
            };
          case 21408:
            return {
              success: false,
              error: 'Permission to send messages to this number is required.'
            };
          case 21610:
            return {
              success: false,
              error: 'Message cannot be sent to this number.'
            };
          case 30007:
            return {
              success: false,
              error: 'Message delivery failed. Please check the phone number.'
            };
          default:
            return {
              success: false,
              error: `WhatsApp service error (${error.code}): ${error.message || 'Unknown error'}`
            };
        }
      }
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Send custom message via WhatsApp
   * @param phoneNumber - Phone number in international format
   * @param message - Custom message to send
   * @returns Promise<SendOTPResult>
   */
  async sendMessage(phoneNumber: string, message: string): Promise<SendOTPResult> {
    try {
      const formattedPhone = this.formatPhoneNumber(phoneNumber);

      // Always log for debugging (both dev and production)
      console.log(`[WhatsApp Custom] Environment: ${process.env.NODE_ENV}`);
      console.log(`[WhatsApp Custom] Sending to: ${formattedPhone}`);
      console.log(`[WhatsApp Custom] From: ${this.config.fromNumber}`);
      console.log(`[WhatsApp Custom] Client initialized: ${!!this.client}`);
      
      if (process.env.NODE_ENV === 'development') {
        console.log(`[WhatsApp Custom] Message: ${message}`);
      }

      if (!this.client) {
        console.error('[WhatsApp Custom] Twilio client not initialized');
        console.error('[WhatsApp Custom] Account SID:', this.config.accountSid ? 'Set' : 'Missing');
        console.error('[WhatsApp Custom] Auth Token:', this.config.authToken ? 'Set' : 'Missing');
        return {
          success: false,
          error: 'WhatsApp service not configured - Twilio credentials missing'
        };
      }

      console.log('[WhatsApp Custom] Attempting to send message via Twilio...');
      const twilioMessage = await this.client.messages.create({
        body: message,
        from: `whatsapp:${this.config.fromNumber!}`,
        to: `whatsapp:+${formattedPhone}`
      });

      console.log('[WhatsApp Custom] Message sent successfully:', twilioMessage.sid);
      return {
        success: true,
        messageId: twilioMessage.sid
      };

    } catch (error: any) {
      console.error('WhatsApp custom message error:', error);
      console.error('Error details:', {
        code: error.code,
        status: error.status,
        message: error.message,
        moreInfo: error.moreInfo
      });
      
      // Handle specific Twilio errors
      if (error.status && error.code) {
        switch (error.code) {
          case 63038:
            return {
              success: false,
              error: 'Daily message limit exceeded. Please try again tomorrow or contact support.'
            };
          case 63003:
            return {
              success: false,
              error: 'Account suspended. Please contact support.'
            };
          case 21211:
            return {
              success: false,
              error: 'Invalid phone number format.'
            };
          case 21408:
            return {
              success: false,
              error: 'Permission to send messages to this number is required.'
            };
          case 21610:
            return {
              success: false,
              error: 'Message cannot be sent to this number.'
            };
          case 30007:
            return {
              success: false,
              error: 'Message delivery failed. Please check the phone number.'
            };
          default:
            return {
              success: false,
              error: `WhatsApp service error (${error.code}): ${error.message || 'Unknown error'}`
            };
        }
      }
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Send payment confirmation via WhatsApp
   * @param phoneNumber - Phone number in international format
   * @param orderId - Order ID
   * @param amount - Payment amount
   * @param invoiceId - Optional invoice ID from Xendit
   * @returns Promise<SendOTPResult>
   */
  async sendPaymentConfirmation(phoneNumber: string, orderId: string, amount: number, invoiceId?: string): Promise<SendOTPResult> {
    try {
      const formattedPhone = this.formatPhoneNumber(phoneNumber);
      const message = this.createPaymentMessage(orderId, amount, invoiceId);

      if (process.env.NODE_ENV === 'development') {
        console.log(`[WhatsApp Payment] Sending to ${formattedPhone}`);
        console.log(`[WhatsApp Payment] Message: ${message}`);
      }

      if (!this.client) {
        return {
          success: false,
          error: 'WhatsApp service not configured'
        };
      }

      const twilioMessage = await this.client.messages.create({
        body: message,
        from: `whatsapp:${this.config.fromNumber!}`,
        to: `whatsapp:+${formattedPhone}`
      });

      return {
        success: true,
        messageId: twilioMessage.sid
      };

    } catch (error: any) {
      console.error('WhatsApp payment confirmation error:', error);
      
      // Handle specific Twilio errors
      if (error.status && error.code) {
        switch (error.code) {
          case 63038:
            return {
              success: false,
              error: 'Daily message limit exceeded. Please try again tomorrow or contact support.'
            };
          case 63003:
            return {
              success: false,
              error: 'Account suspended. Please contact support.'
            };
          case 21211:
            return {
              success: false,
              error: 'Invalid phone number format.'
            };
          case 21408:
            return {
              success: false,
              error: 'Permission to send messages to this number is required.'
            };
          case 21610:
            return {
              success: false,
              error: 'Message cannot be sent to this number.'
            };
          case 30007:
            return {
              success: false,
              error: 'Message delivery failed. Please check the phone number.'
            };
          default:
            return {
              success: false,
              error: `WhatsApp service error (${error.code}): ${error.message || 'Unknown error'}`
            };
        }
      }
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}

// Export singleton instance
export const whatsappService = new WhatsAppService();

// Export class for custom configurations
export { WhatsAppService };