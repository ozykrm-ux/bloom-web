# Bloom · Walk into English (standalone website)

Everything runs outside Claude:
- Lessons, 3D village, quizzes: plain files in `public/`.
- Voice (Play): the browser's English voice.
- Mic (Speak): the browser's speech recognition (best in Chrome or Edge on a computer or Android).
- AI tutor (chat, corrections, Speak feedback, sentence breakdowns), in this order:
  1. `api/ask.js` with Claude, only if the site runs on Vercel with an API key (optional, paid).
  2. Otherwise a free AI model that runs inside the visitor's browser (WebLLM, Llama 3.2 3B). Needs Chrome or Edge with WebGPU, best on a computer. About 2 GB downloads once, after the visitor agrees.
  3. Otherwise the free LanguageTool grammar checker corrects Speak and chat answers (no AI, no key).
- Progress: saved in each visitor's browser.

## Free hosting: GitHub Pages
The `gh-pages` branch holds the contents of `public/`. Settings → Pages → Branch: gh-pages, folder /(root).

## Optional: Deploy on Vercel with Claude (paid API)
1. Create an Anthropic API key at https://console.anthropic.com (Settings → API keys). Set a monthly spend limit there.
2. On GitHub: New repository → upload ALL files and folders of this project (keep the folders `api` and `public`).
3. On Vercel: Add New → Project → import that repository → open "Environment Variables" and add:
   - `ANTHROPIC_API_KEY` = your key
   - `BLOOM_PASSWORD` = a password for the AI tutor (recommended, so strangers can't spend your credit)
4. Press Deploy. Your site will be at `https://<project-name>.vercel.app`.

To change the model, edit `MODEL` in `api/ask.js`.
