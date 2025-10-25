# Bash Commands Reference

Semua perintah dalam proyek ini harus dijalankan menggunakan **bash**, bukan PowerShell.

## Setup Awal

```bash
# Install dependencies
npm install

# Create environment file
touch .env.local

# Create admin user
npm run create-admin
```

## Development

```bash
# Start development server
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Run linting
npm run lint
```

## Testing & Debugging

```bash
# Test WhatsApp setup
node check-whatsapp-setup.js

# Test OTP WhatsApp
node test-otp-whatsapp.js

# Test checkout notification
node test-checkout-notification.js

# Test payment webhook
node test-payment-webhook.js

# Debug environment variables
node debug-whatsapp-env.js

# Check sandbox status
node check-sandbox-status.js

# Test template message
node test-template-message.js
```

## Database Scripts

```bash
# Check users in database
node scripts/check-users.js

# Clean database
node scripts/clean-database.js

# Drop old index
node scripts/drop-old-index.js

# Fix database issues
node scripts/fix-database.js
```

## Important Notes

1. **Selalu gunakan bash** untuk menjalankan semua perintah
2. **Jangan gunakan PowerShell** karena dapat menyebabkan masalah dengan environment variables dan path
3. Pastikan Node.js versi 20.x terinstall
4. File `.env.local` harus ada dan berisi konfigurasi yang benar

## Troubleshooting

Jika ada masalah dengan perintah:

```bash
# Check Node.js version
node --version

# Check npm version
npm --version

# Clear npm cache
npm cache clean --force

# Reinstall dependencies
rm -rf node_modules package-lock.json
npm install
```