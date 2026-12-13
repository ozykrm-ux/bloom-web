# Bloom · Walk into English (standalone website)

Everything runs outside Claude:
- Lessons, 3D village, quizzes: plain files in `public/`.
- Voice (Play): the browser's English voice.
- Mic (Speak): the browser's speech recognition (best in Chrome or Edge on a computer or Android).
- AI tutor (chat, corrections, Speak feedback): `api/ask.js` calls Claude with YOUR API key, kept on the server.
- Progress: saved in each visitor's browser.

## Deploy on Vercel (free plan)
1. Create an Anthropic API key at https://console.anthropic.com (Settings → API keys). Set a monthly spend limit there.
2. On GitHub: New repository → upload ALL files and folders of this project (keep the folders `api` and `public`).
3. On Vercel: Add New → Project → import that repository → open "Environment Variables" and add:
   - `ANTHROPIC_API_KEY` = your key
   - `BLOOM_PASSWORD` = a password for the AI tutor (recommended, so strangers can't spend your credit)
4. Press Deploy. Your site will be at `https://<project-name>.vercel.app`.

To change the model, edit `MODEL` in `api/ask.js`.
