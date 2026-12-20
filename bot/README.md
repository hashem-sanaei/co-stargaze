# Co-Stargaze Telegram Bot Handler (Free Cloudflare Worker)

This optional, zero-cost Cloudflare Worker responds to `/start` and `/help` with a short English quick guide and an inline **Open Co-Stargaze** Mini App button (and forwards `/start 4821` or `/start room_4821` straight to `?room=4821`).

No bot token is ever committed to the repository—all secrets live inside Cloudflare.

## Deploy in 3 steps

1. **Rotate your token** in `@BotFather` (`/revoke`) if your previous token was ever shared, then deploy from `bot/`:
   ```sh
   cd bot
   npx wrangler login
   npx wrangler secret put BOT_TOKEN
   npx wrangler secret put WEBHOOK_SECRET   # any random string, e.g. 32+ chars
   npx wrangler deploy
   ```

2. **Point Telegram's webhook** to your deployed Worker URL:
   ```sh
   curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
     -d "url=https://<your-worker>.workers.dev" \
     -d "secret_token=<WEBHOOK_SECRET>" \
     -d "allowed_updates=[\"message\"]"
   ```

3. *(Optional)* **Save user `chat_id`s for future broadcasts:**
   ```sh
   npx wrangler kv namespace create SUBSCRIBERS
   ```
   Uncomment the `[[kv_namespaces]]` block in `wrangler.toml`, paste the returned namespace ID, and run `npx wrangler deploy` again.

## Note on existing users

Telegram's Bot API does not provide a list of users who previously pressed `/start`. Existing users already see the persistent Mini App menu button next to the message box; they will receive the tutorial message once they tap `/start` again after the webhook is active.
