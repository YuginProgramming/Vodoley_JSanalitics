# Telegram Bot Token Update

## 🔄 Token Changed

**Old Token:** `8399296269:AAHdYWAD4YUf1xIw3B950Gh6XaWZ47lGvXw`  
**New Token:** `7814935818:AAE2ZW4EKfPfHMKsjBmOy5P0iMHcp1vgRx0`

## 📝 Files Updated

- `bot_main.js` - Updated bot token
- `BOT_SETUP.md` - Updated documentation

## 🚀 How to Use New Token

### 1. Update Bot Token
The token has been updated in `bot_main.js`:
```javascript
const TOKEN = "7814935818:AAE2ZW4EKfPfHMKsjBmOy5P0iMHcp1vgRx0";
```

### 2. Restart Bot
```bash
# Stop current bot (if running)
# Then restart with new token
npm run bot
```

### 3. Test New Bot
1. Open Telegram
2. Search for the new bot using the new token
3. Send `/start` to test
4. Use "q_analyzez_dv" button to test functionality

## 🔧 Environment Variable Option

For better security, you can also set the token as an environment variable:

```bash
# Set environment variable
export TELEGRAM_BOT_TOKEN="7814935818:AAE2ZW4EKfPfHMKsjBmOy5P0iMHcp1vgRx0"

# Update bot_main.js to use environment variable
const TOKEN = process.env.TELEGRAM_BOT_TOKEN || "7814935818:AAE2ZW4EKfPfHMKsjBmOy5P0iMHcp1vgRx0";
```

## ✅ Verification

The bot should now respond to the new token. Test by:
1. Sending `/start` command
2. Clicking "q_analyzez_dv" button
3. Verifying device analysis works correctly

---

*Token updated: January 2025*
*New bot ready for use*
