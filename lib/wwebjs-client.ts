// WhatsApp Web Client using whatsapp-web.js
import { Client, LocalAuth, MessageMedia } from 'whatsapp-web.js';
import qrcode from 'qrcode-terminal';

export interface WhatsAppWebConfig {
  sessionName?: string;
  headless?: boolean;
  puppeteerOptions?: any;
}

export interface SendMessageResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

class WhatsAppWebService {
  private client: Client | null = null;
  private isReady: boolean = false;
  private isInitializing: boolean = false;
  private config: WhatsAppWebConfig;

  constructor(config: WhatsAppWebConfig = {}) {
    this.config = {
      sessionName: config.sessionName || 'whatsapp-session',
      headless: config.headless !== false, // Default to headless
      ...config
    };
  }

  /**
   * Initialize WhatsApp Web client
   */
  async initialize(): Promise<void> {
    if (this.isInitializing || this.isReady) {
      return;
    }

    this.isInitializing = true;

    try {
      this.client = new Client({
        authStrategy: new LocalAuth({
          clientId: this.config.sessionName
        }),
        puppeteer: {
          headless: this.config.headless,
          args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--single-process',
            '--disable-gpu',
            '--disable-web-security',
            '--disable-features=VizDisplayCompositor',
            '--disable-background-timer-throttling',
            '--disable-backgrounding-occluded-windows',
            '--disable-renderer-backgrounding',
            '--disable-extensions',
            '--disable-plugins',
            '--disable-default-apps',
            '--no-default-browser-check',
            '--disable-hang-monitor',
            '--disable-prompt-on-repost',
            '--disable-sync',
            '--disable-translate',
            '--disable-ipc-flooding-protection'
          ],
          timeout: 60000,
          handleSIGINT: false,
          handleSIGTERM: false,
          handleSIGHUP: false
        }
      });

      // Event handlers with improved error handling
      this.client.on('qr', (qr) => {
        console.log('📱 WhatsApp Web QR Code:');
        qrcode.generate(qr, { small: true });
        console.log('Scan the QR code above with your WhatsApp mobile app');
      });

      this.client.on('ready', () => {
        console.log('✅ WhatsApp Web client is ready!');
        this.isReady = true;
        this.isInitializing = false;
      });

      this.client.on('authenticated', () => {
        console.log('🔐 WhatsApp Web client authenticated');
      });

      this.client.on('auth_failure', (msg) => {
        console.error('❌ WhatsApp Web authentication failed:', msg);
        this.isInitializing = false;
        this.isReady = false;
      });

      this.client.on('disconnected', (reason) => {
        console.log('🔌 WhatsApp Web client disconnected:', reason);
        this.isReady = false;
        this.isInitializing = false;
      });

      // Add error event handler
      this.client.on('error', (error) => {
        console.error('❌ WhatsApp Web client error:', error);
        this.isReady = false;
        this.isInitializing = false;
      });

      await this.client.initialize();
    } catch (error) {
      console.error('❌ Failed to initialize WhatsApp Web client:', error);
      this.isInitializing = false;
      this.isReady = false;
      throw error;
    }
  }

  /**
   * Check if client is ready
   */
  isClientReady(): boolean {
    return this.isReady && this.client !== null;
  }

  /**
   * Wait for client to be ready
   */
  async waitForReady(timeout: number = 60000): Promise<boolean> {
    const startTime = Date.now();
    
    while (!this.isClientReady() && (Date.now() - startTime) < timeout) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
    return this.isClientReady();
  }

  /**
   * Format phone number for WhatsApp Web
   * @param phoneNumber - Phone number (e.g., 081234567890 or +6281234567890)
   * @returns Formatted phone number with country code and @c.us suffix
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
    
    return cleaned + '@c.us';
  }

  /**
   * Send message via WhatsApp Web
   * @param phoneNumber - Phone number
   * @param message - Message to send
   * @returns Promise<SendMessageResult>
   */
  async sendMessage(phoneNumber: string, message: string): Promise<SendMessageResult> {
    const maxRetries = 3;
    let lastError: any;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        if (!this.isClientReady()) {
          console.log(`⏳ WhatsApp Web client not ready (attempt ${attempt}/${maxRetries}), attempting to initialize...`);
          await this.initialize();
          
          const isReady = await this.waitForReady(30000);
          if (!isReady) {
            throw new Error('WhatsApp Web client not ready after initialization timeout');
          }
        }

        const formattedNumber = this.formatPhoneNumber(phoneNumber);
        
        // Check if number is registered on WhatsApp
        const isRegistered = await this.client!.isRegisteredUser(formattedNumber);
        if (!isRegistered) {
          return {
            success: false,
            error: 'Phone number is not registered on WhatsApp'
          };
        }

        // Send message
        const sentMessage = await this.client!.sendMessage(formattedNumber, message);
        
        console.log(`✅ WhatsApp message sent to ${phoneNumber}: ${sentMessage.id._serialized}`);
        
        return {
          success: true,
          messageId: sentMessage.id._serialized
        };

      } catch (error: any) {
        lastError = error;
        console.error(`❌ WhatsApp Web send message error (attempt ${attempt}/${maxRetries}):`, error);
        
        // If it's a protocol error or execution context destroyed, reset client
        if (error.message && (
          error.message.includes('Protocol error') || 
          error.message.includes('Execution context was destroyed') ||
          error.message.includes('Target closed')
        )) {
          console.log('🔄 Resetting WhatsApp Web client due to protocol error...');
          await this.resetClient();
          
          if (attempt < maxRetries) {
            console.log(`⏳ Waiting 5 seconds before retry ${attempt + 1}...`);
            await new Promise(resolve => setTimeout(resolve, 5000));
            continue;
          }
        }
        
        // If not a protocol error or last attempt, break
        if (attempt === maxRetries) {
          break;
        }
        
        // Wait before retry
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    return {
      success: false,
      error: lastError instanceof Error ? lastError.message : 'Unknown error after multiple attempts'
    };
  }

  /**
   * Reset client connection
   */
  private async resetClient(): Promise<void> {
    try {
      if (this.client) {
        await this.client.destroy();
      }
    } catch (error) {
      console.error('Error destroying client:', error);
    } finally {
      this.client = null;
      this.isReady = false;
      this.isInitializing = false;
    }
  }

  /**
   * Send OTP via WhatsApp Web
   * @param phoneNumber - Phone number
   * @param otp - 6-digit OTP code
   * @returns Promise<SendMessageResult>
   */
  async sendOTP(phoneNumber: string, otp: string): Promise<SendMessageResult> {
    const message = this.createOTPMessage(otp);
    return this.sendMessage(phoneNumber, message);
  }

  /**
   * Send checkout notification via WhatsApp Web
   * @param phoneNumber - Phone number
   * @param items - Array of checkout items
   * @param total - Total amount
   * @param paymentLink - Optional payment link
   * @returns Promise<SendMessageResult>
   */
  async sendCheckoutNotification(phoneNumber: string, items: any[], total: number, paymentLink?: string): Promise<SendMessageResult> {
    const message = this.createCheckoutMessage(items, total, paymentLink);
    return this.sendMessage(phoneNumber, message);
  }

  /**
   * Send payment confirmation via WhatsApp Web
   * @param phoneNumber - Phone number
   * @param orderId - Order ID
   * @param amount - Payment amount
   * @param invoiceId - Optional invoice ID
   * @returns Promise<SendMessageResult>
   */
  async sendPaymentConfirmation(phoneNumber: string, orderId: string, amount: number, invoiceId?: string): Promise<SendMessageResult> {
    const message = this.createPaymentMessage(orderId, amount, invoiceId);
    return this.sendMessage(phoneNumber, message);
  }

  /**
   * Create OTP message template
   */
  private createOTPMessage(otp: string): string {
    return `Kode OTP Anda adalah: *${otp}*\n\nKode ini berlaku selama 5 menit. Jangan bagikan kode ini kepada siapapun.\n\n- OTP Gateway System`;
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
    
    message += `📄 *Order ID:* ${orderId}\n`;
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
   * Destroy client connection
   */
  async destroy(): Promise<void> {
    try {
      if (this.client) {
        console.log('🛑 Destroying WhatsApp Web client...');
        await this.client.destroy();
      }
    } catch (error) {
      console.error('Error destroying WhatsApp Web client:', error);
    } finally {
      this.client = null;
      this.isReady = false;
      this.isInitializing = false;
    }
  }

  /**
   * Health check for the WhatsApp Web client
   */
  async healthCheck(): Promise<{ healthy: boolean; status: string; error?: string }> {
    try {
      if (!this.client) {
        return { healthy: false, status: 'Client not initialized' };
      }

      if (!this.isReady) {
        return { healthy: false, status: 'Client not ready' };
      }

      // Try to get client info as a health check
      const info = this.client.info;
      if (info && info.wid) {
        return { healthy: true, status: 'Client ready and connected' };
      } else {
        return { healthy: false, status: 'Client info not available' };
      }
    } catch (error: any) {
      return { 
        healthy: false, 
        status: 'Health check failed', 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }
}

// Export singleton instance
export const whatsappWebService = new WhatsAppWebService();

// Export class for custom configurations
export { WhatsAppWebService };