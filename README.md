# PulseLite Music

Standalone, ad-free web music player inspired by YouTube Music and background-audio players. Built as a Progressive Web App (PWA) with lock-screen Media Session controls, OLED battery-saver mode, a 5-band Web Audio equalizer, local audio uploads (IndexedDB), and optional Firebase + Google OAuth sync.

## Architecture

```text
.
├── server.ts                  # Thin Express + Vite middleware / static dist entrypoint
├── server/
│   ├── config.ts              # Env-driven server config & relay lists
│   ├── http.ts                # SSRF guard, timeout JSON fetch, Range+CORS audio proxy
│   ├── types.ts               # Shared backend music types
│   ├── providers/
│   │   ├── youtube.ts         # Piped/Invidious search, oEmbed metadata, audio stream cache
│   │   └── audius.ts          # Audius open catalog search, trending & stream URLs
│   └── routes/
│       └── music.ts           # Express Router mounted at /api/music
├── src/
│   ├── components/            # Reusable UI (player bar, overlays, modals, sign-in)
│   ├── contexts/              # Auth, Library (Firestore + IndexedDB + YT API), Player
│   ├── hooks/                 # PWA install prompt, online/offline status
│   ├── lib/                   # Firebase init, API client, EQ presets, local IndexedDB
│   ├── types/                 # Shared frontend TypeScript models
│   └── views/                 # Home, Search, Library, Uploads
├── firestore.rules            # Firestore security rules
├── firebase-blueprint.json    # Data schema definition for Firestore
└── firebase-applet-config.json # Active Firebase project config (replace for standalone deploy)
```

## API Endpoints (`/api/music`)

- `GET /api/music/status` — Relay counts (Piped/Invidious) and Audius availability.
- `GET /api/music/trending?source=all|youtube|audius&genre=...` — Trending tracks feed.
- `GET /api/music/search?q=...&source=youtube|audius|all` — Search catalog or resolve a pasted YouTube / YouTube Music URL.
- `GET /api/music/resolve?url=...` — Resolve metadata for a YouTube / YouTube Music link.
- `GET /api/music/stream/:source/:id` — Range-aware, CORS-enabled audio byte proxy (`?retry=1` bypasses stream cache).

## Environment Variables

Copy `.env.example` to `.env` for local overrides (never commit real secrets):

- `PORT` — HTTP server port (default `3000`).
- `PIPED_INSTANCES` — Optional comma-separated HTTPS Piped API URLs (validated against SSRF rules).
- `INVIDIOUS_INSTANCES` — Optional comma-separated HTTPS Invidious API URLs (validated against SSRF rules).
- `APP_URL` — Public base URL where the app is hosted.

## Local Development

```bash
npm install
npm run dev      # Express server with Vite middleware on http://localhost:3000
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # Production frontend + PWA bundle in dist/
npm start        # Production Node 22 server serving dist/ and /api/music
```

Security rules linting:

```bash
npx eslint firestore.rules
```

## Deploy on Railway

1. Export/push this repository to GitHub.
2. In **Railway**, create a **New Project → Deploy from GitHub Repo** and select this repository.
3. Railway automatically detects `railway.json` and `Dockerfile` (Node.js 22), runs `npm run build`, starts with `npm start`, injects `PORT`, and verifies `/api/health`.
4. Optional environment variables (`PIPED_INSTANCES`, `INVIDIOUS_INSTANCES`, `APP_URL`) can be added in Railway **Variables**.
5. After deploying, generate a public HTTPS domain in Railway **Settings → Networking** (and add that domain to Firebase Authorized Domains if using Google Sign-In).


## Using a Dedicated Firebase Project (Standalone Isolation)

To keep PulseLite Music completely isolated from any other Firebase app (separate Auth users, OAuth client, and database):

1. Create a brand-new project in the Firebase Console and enable **Google** sign-in under Authentication.
2. Create a Firestore database and deploy `firestore.rules` (keep `firebase-blueprint.json` in sync).
3. Replace `firebase-applet-config.json` with your new project's web config and `firestoreDatabaseId` (and configure the OAuth client ID with the `https://www.googleapis.com/auth/youtube.readonly` scope if you want YouTube library import).
4. Keep the YouTube OAuth access token in memory only (as implemented in `src/contexts/AuthContext.tsx`) — never persist it in `localStorage`.

## Future Roadmap

- Self-hosted dedicated audio relay backend (`PIPED_INSTANCES` / custom proxy) for reliable background playback independent of public instances.
- Synced lyrics overlay and rich track metadata enrichment.
- Gapless playback and configurable crossfade between queued tracks.
- Selective offline caching of open-catalog tracks alongside local uploads.
- Shareable public/collaborative playlists with updated Firestore security rules.
- Automated unit and integration tests for `/server/providers/*` and `/api/music/*`.
