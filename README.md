# ChessUp

A responsive English/Arabic chess learning and playing app built with React, TypeScript, Vite, Supabase, chess.js, and Stockfish.

## Requirements

- Node.js 20.19+ (or 22.12+) and npm
- A Supabase project for sign-up, login, and profiles
- Internet access for installing packages

## 1. Run locally

```bash
npm install
cp .env.example .env
npm run dev
```

Open the local URL printed by Vite. The chess game and rules guide work without Supabase. Authentication requires the environment variables below.

## 2. Connect Supabase

1. Create a project at https://supabase.com.
2. Open **Project Settings → API** and copy the Project URL and `anon` / publishable key.
3. Paste them into `.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Open **SQL Editor** in Supabase, paste the full contents of `supabase/schema.sql`, and run it.
5. In **Authentication → URL Configuration**, add your local URL (for example `http://localhost:5173`) and your deployed Vercel URL to the allowed redirect URLs.
6. In **Authentication → Providers → Email**, enable email/password sign-in. For quick testing you may turn off email confirmation; for a public app, keep confirmation enabled and configure SMTP.

The app uses only the public anon key in the browser. Never put a Supabase service-role key in `.env` or frontend code.

## 3. GitHub

Create an empty GitHub repository, then run:

```bash
git init
git add .
git commit -m "Initial ChessUp project"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

## 4. Deploy to Vercel

1. Sign in to https://vercel.com and choose **Add New → Project**.
2. Import your GitHub repository.
3. Framework preset: **Vite**. Build command: `npm run build`. Output directory: `dist`.
4. Add the same two environment variables from `.env` under **Settings → Environment Variables**.
5. Deploy. Add the production domain to Supabase's allowed redirect URLs.

## Game features

- Local pass-and-play for two players on one device.
- Stockfish computer opponent with Medium and Hard settings.
- Legal move validation through chess.js, including castling, en passant, promotion, check, mate, stalemate, and draws.
- Engine move evaluation with a plain-language move label and best-line suggestion when available.
- Arabic/English interface with RTL/LTR layout.
- Rules guide and basic Supabase account/profile screen.

## Stockfish note

The `postinstall` script copies Stockfish 19 lite single-threaded JavaScript and WASM files from the installed `stockfish` package into `public/stockfish`. The app starts that engine as a dedicated browser Web Worker. Both files are self-hosted by Vite/Vercel; no engine CDN is required. The lite single-threaded build does not require cross-origin isolation. Stockfish is GPL-3.0; review its license obligations before distributing a modified or combined application.

## Project structure

```text
src/
  components/ChessBoard.tsx
  engine/stockfish.worker.ts
  lib/supabase.ts
  App.tsx
  i18n.ts
  main.tsx
  styles.css
supabase/schema.sql
```
