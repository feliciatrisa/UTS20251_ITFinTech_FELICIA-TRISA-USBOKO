require('dotenv').config({ path: '.env.local' });

console.log('🔍 Debugging WhatsApp Environment Variables...\n');

// Check environment variables
console.log('Environment Variables Status:');
console.log('TWILIO_ACCOUNT_SID:', process.env.TWILIO_ACCOUNT_SID ? '✅ Set' : '❌ Missing');
console.log('TWILIO_AUTH_TOKEN:', process.env.TWILIO_AUTH_TOKEN ? '✅ Set' : '❌ Missing');
console.log('TWILIO_WHATSAPP_FROM:', process.env.TWILIO_WHATSAPP_FROM || 'Using default: whatsapp:+14155238886');

// Check if credentials are valid format
if (process.env.TWILIO_ACCOUNT_SID) {
    console.log('Account SID format:', process.env.TWILIO_ACCOUNT_SID.startsWith('AC') ? '✅ Valid' : '❌ Invalid (should start with AC)');
}

if (process.env.TWILIO_AUTH_TOKEN) {
    console.log('Auth Token length:', process.env.TWILIO_AUTH_TOKEN.length, 'characters');
}

console.log('\n📋 Configuration Summary:');
console.log('- WhatsApp service will use Twilio client:', !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN));
console.log('- Default sandbox number will be used for testing');

if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
    console.log('\n❌ Missing Twilio credentials!');
    console.log('Please add to .env.local using bash:');
    console.log('');
    console.log('# Create .env.local file');
    console.log('touch .env.local');
    console.log('');
    console.log('# Add these variables to .env.local:');
    console.log('TWILIO_ACCOUNT_SID=your_account_sid');
    console.log('TWILIO_AUTH_TOKEN=your_auth_token');
    console.log('TWILIO_WHATSAPP_FROM=whatsapp:+14155238886');
}