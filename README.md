# PulseLite Music

YouTube Music-style web player that wraps the **official YouTube IFrame Player**. Search, queue, library, and now playing stay in PulseLite. Ads, region rules, Google/YouTube sign-in, and YouTube Premium are handled by YouTube itself.

Local MP3 uploads and Audius Open Catalog playback are unchanged. YouTube audio is never proxied, cached, or extracted.

## Architecture

```text
.
├── server.ts                  # Express + Vite middleware / static dist entrypoint
├── server/
│   ├── config.ts              # Env-driven server config
│   ├── http.ts                # SSRF guard, timeout JSON fetch, Audius audio proxy
│   ├── types.ts               # Shared backend music types
│   ├── providers/
│   │   ├── youtube.ts         # Official YouTube Data API search/metadata + oEmbed link resolve
│   │   └── audius.ts          # Audius open catalog search, trending & stream URLs
│   └── routes/
│       └── music.ts           # Express Router mounted at /api/music
├── src/
│   ├── components/            # UI, official YouTube player host, overlays
│   ├── contexts/              # Auth, Library, Player
│   ├── hooks/                 # PWA install prompt, online/offline status
│   ├── lib/                   # Firebase init, API client, YouTube IFrame API loader
│   ├── types/                 # Shared frontend TypeScript models
│   └── views/                 # Home, Search, Library, Uploads
```

## YouTube playback

- Tracks play only through the official YouTube IFrame Player (`https://www.youtube.com/iframe_api`).
- The player stays visible. PulseLite does not hide the embed, skip ads, or bypass login, region, or Premium.
- Pasted `youtube.com`, `music.youtube.com`, and `youtu.be` links resolve with official oEmbed (no API key required).
- Catalog search, durations, and YouTube trending require `YOUTUBE_API_KEY` (YouTube Data API v3).
- There is no Piped, Invidious, or other unofficial stream fallback.

## API Endpoints (`/api/music`)

- `GET /api/music/status` — Whether official YouTube Data API search is configured, plus Audius availability.
- `GET /api/music/trending?source=all|youtube|audius&genre=...` — Trending feed. YouTube trending is empty without a Data API key.
- `GET /api/music/search?q=...&source=youtube|audius|all` — Search catalog or resolve a pasted YouTube link.
- `GET /api/music/resolve?url=...` — Resolve metadata for a YouTube / YouTube Music link.
- `GET /api/music/stream/audius/:id` — Range-aware Audius audio proxy for Open Catalog only.
- `GET /api/music/stream/youtube/:id` — Returns `410 YT_OFFICIAL_EMBED_ONLY`. YouTube is not streamed as bytes.

## Lock screen, Siri, AirPods, and background playback

Local files and Audius can still use the Media Session API for lock-screen and some headphone controls.

YouTube playback runs inside YouTube’s cross-origin iframe:

- PulseLite can show now-playing metadata and try to forward play/pause/next when the OS delivers those events to the page.
- iOS Safari, lock screen, Siri, and AirPods usually bind to a media element the page owns. The official embed does not provide reliable background audio, lock-screen transport, Siri playback, or AirPods skip while the app is backgrounded or the screen is locked.
- YouTube and the browser decide whether the embed keeps playing when the tab is hidden. PulseLite does not restore background YouTube audio by extracting streams.

## Environment Variables

Copy `.env.example` to `.env` for local overrides (never commit real secrets):

- `PORT` — HTTP server port (default `3000`).
- `YOUTUBE_API_KEY` — Optional YouTube Data API v3 key for official search and trending.
- `APP_URL` — Public base URL where the app is hosted.

## Local Development

```bash
npm install
npm run dev      # Express server with Vite middleware on http://localhost:3000
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # Production frontend + PWA bundle in dist/
npm start        # Production Node 22 server serving dist/ and /api/music
```

## Deploy on Railway

1. Export/push this repository to GitHub.
2. In **Railway**, create a **New Project → Deploy from GitHub Repo** and select this repository.
3. Railway detects `railway.json` and `Dockerfile` (Node.js 22), runs `npm run build`, starts with `npm start`, injects `PORT`, and verifies `/api/health`.
4. Optional: set `YOUTUBE_API_KEY` and `APP_URL` in Railway **Variables**.
5. After deploying, generate a public HTTPS domain and add it to Firebase Authorized Domains if using Google Sign-In.

## Using a Dedicated Firebase Project (Standalone Isolation)

1. Create a brand-new project in the Firebase Console and enable **Google** sign-in under **Authentication → Sign-in method**.
2. Create a **Firestore Database**.
3. Set the `VITE_FIREBASE_*` build variables, or replace `firebase-applet-config.json`.
4. Deploy Firestore rules and indexes with the Firebase CLI.
5. Keep the YouTube OAuth access token in memory only — never persist it in `localStorage`.

Library import still uses the signed-in user’s official YouTube Data API OAuth token. That is separate from YouTube Premium in the embed.
