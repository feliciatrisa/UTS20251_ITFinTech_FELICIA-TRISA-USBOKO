const axios = require('axios');
require('dotenv').config({ path: '.env.local' });

console.log('🧪 Testing Xendit Payment Webhook...\n');

// Simulate Xendit webhook payload for successful payment
const webhookPayload = {
  id: "test-invoice-id-123",
  external_id: "67199b8b7e8c123456789abc", // Valid MongoDB ObjectId format
  status: "PAID",
  amount: 50000,
  paid_amount: 50000,
  paid_at: new Date().toISOString(),
  payment_method: "BANK_TRANSFER",
  payment_channel: "BCA",
  payment_destination: "12345678901",
  description: "Test payment for checkout",
  created: new Date().toISOString(),
  updated: new Date().toISOString(),
  metadata: {
    phone_number: "+6281217395849" // Add phone number in metadata
  }
};

async function testWebhook() {
  try {
    console.log('📤 Sending test webhook payload...');
    console.log('Payload:', JSON.stringify(webhookPayload, null, 2));
    
    const response = await axios.post('http://localhost:3000/api/webhooks/xendit', webhookPayload, {
      headers: {
        'Content-Type': 'application/json',
        'x-callback-token': process.env.XENDIT_CALLBACK_TOKEN || 'test-token'
      }
    });
    
    console.log('\n✅ Webhook Response:');
    console.log('Status:', response.status);
    console.log('Data:', response.data);
    
    if (response.data.ok) {
      console.log('\n🎉 Webhook processed successfully!');
      console.log('Check your WhatsApp for payment confirmation message.');
    } else {
      console.log('\n❌ Webhook failed:', response.data.error);
    }
    
  } catch (error) {
    console.log('\n❌ Error testing webhook:');
    
    if (error.response) {
      console.log('Status:', error.response.status);
      console.log('Data:', error.response.data);
    } else if (error.request) {
      console.log('No response received. Is the server running?');
      console.log('Run in bash: npm run dev');
    } else {
      console.log('Error:', error.message);
    }
  }
}

console.log('Environment check:');
console.log('XENDIT_CALLBACK_TOKEN:', process.env.XENDIT_CALLBACK_TOKEN ? '✅ Set' : '❌ Missing');
console.log('Server URL: http://localhost:3000/api/webhooks/xendit');
console.log('');

testWebhook();