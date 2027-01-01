# Sonetopia

Web app for a personal music library: upload your own audio or import it from a link, organise it into playlists and queues, and play it with synced lyrics. Nothing is public.

This is the frontend. The backend lives in [`sonetopia-api`](../sonetopia-api).

- **Stack:** React 19, TypeScript, Vite, Tailwind CSS 4, [Base UI](https://base-ui.com) components (shadcn style), React Router
- **Tests:** Vitest + Testing Library

## Features

- **Library:** upload MP3/M4A/WAV/OGG (up to 100 MB each) with title, artist, album, year, type and cover, or import from YouTube Music, YouTube, SoundCloud and more by searching or pasting a link
- **Playlist import:** paste a public YouTube, YouTube Music or Spotify playlist, pick the songs that fit your storage, and the server brings them in one by one
- **Playlists, queue and player:** your own playlist covers (or a collage of the tracks' covers), shuffle, repeat, drag to reorder, a sleep timer, and a full-screen player (double-tap left or right of the cover to seek 10 seconds)
- **Equalizer:** five bands with presets, opened from the sidebar (beta), off by default. It needs the API to send CORS headers on media; without them it turns itself off and playback continues
- **Languages:** Indonesian and English, following the browser until one is chosen
- **Lyrics:** found automatically on [LRCLIB](https://lrclib.net) by title, artist and duration, or chosen by hand. You can also write or correct them in the app, marking the time of each line while the song plays, or upload your own `.lrc` (synced) or `.txt` file. Your own lyrics win over LRCLIB
- **Animated lyrics:** several themes (including a code editor, the same code filmed by a moving camera, a chat, and a film that goes from app to app and is another one every time), with a stage view for full screen
- **Sharing:** pick up to five lyric lines and share them as an image with the cover and title, or export a video of any animated theme, vertical (9:16) or wide (16:9). The logo over Fusion and Cinematic Code can be switched off. Who can export videos is set by `VITE_VIDEO_EXPORT`
- **Accounts:** email and password, Google and GitHub sign-in, email verification, and password reset
- **Seats and storage:** accounts are limited by the server (a waiting list when it is full) and each account has a storage quota. When either runs out the app explains it kindly and links to ways to support the project (`src/lib/support.ts`)

## Getting started

You need a current Node.js LTS and a running [`sonetopia-api`](../sonetopia-api).

```bash
npm install
cp .env.example .env     # then edit it, see below
npm run dev
```

The dev server runs on <http://localhost:5173>. Requests to `/api` are proxied to `http://localhost:8080` (`vite.config.ts`), so with the API running locally you can leave `VITE_API_BASE_URL` pointing at it.

### Environment variables

All of them are read at build time and end up in the browser bundle, so never put a secret here.

| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | Base URL of the API including `/api/v1/`, for example `https://api.example.com/api/v1/` |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client id. Without it the Google button is hidden |
| `VITE_GITHUB_CLIENT_ID` | GitHub OAuth client id. Without it GitHub sign-in reports it is not configured |
| `VITE_GITHUB_REDIRECT_URI` | Must match the callback registered at GitHub: `<origin>/auth/github/callback` |
| `VITE_LRCLIB_CLIENT` | Sent to lrclib.net as `Lrclib-Client` so it can identify the app, for example `Sonetopia (https://your-domain.example)` |
| `VITE_VIDEO_EXPORT` | Who can export lyrics as a video: `admin` (the default) or `everyone`. Rebuild after changing it. It only hides the feature: videos are made in the browser, so the API has no part in it |
| `VITE_PROMO_STUDIO` | `show` puts the promo studio in the sidebar for administrators; `hide` is the default. Its page, `/promo-studio`, works for them either way |

The API must also know where this app lives: `CORS_ALLOWED_ORIGINS` for browser requests and `PASSWORD_RESET_URL` (`<origin>/reset-password`) for the link in the reset email.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check (`tsc -b`) and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint |
| `npm test` | Run the tests once |

## Routes

| Path | Page |
|---|---|
| `/` | Dashboard |
| `/library`, `/queue`, `/upload` | Library, queue, upload and import |
| `/playlists/:id` | A playlist |
| `/account` | Profile, storage and account deletion |
| `/now-playing` | Full-screen player (audio keeps playing underneath) |
| `/about` | About page |
| `/verify-email?token=` | Target of the verification email |
| `/reset-password?token=` | Target of the password reset email |
| `/auth/github/callback` | GitHub OAuth return |

## Project layout

```
src/
  api/          calls to the API (one file per area) and the shared request client
  components/   UI by area: player, upload, track, auth, support, layout; ui/ holds the base components
  lib/          state and logic: auth, library, lyrics, animated lyrics, storage limits, support links
  pages/        route components
```

Where to change things:

- **Support links** (Trakteer, PayPal) and the kind messages shown when the server is full: `src/lib/support.ts`
- **Translations:** `src/lib/i18n/id.ts`, keyed by the English text (a missing one fails the type check), and `server-errors.ts` for the API's error codes
- **Equalizer bands and presets:** `src/lib/equalizer.ts`
- **Lyrics lookup and file parsing:** `src/lib/lyrics.ts`
- **Animated lyrics themes:** `src/components/player/animated-lyrics/themes.tsx`, with the text-to-code logic in `src/lib/animated-lyrics.ts`; the cinematic code theme is painted on a canvas by `src/lib/cinematic`, on screen and in exported videos alike. So is the fusion theme, by `src/lib/fusion`: a scene is one file in `scenes/`, plus a line in `CAST` (`film.ts`) with the screen shapes it fits

## Deployment

`npm run build` produces a static site in `dist/`. Serve it from any static host and make unknown paths fall back to `index.html`, because routing happens in the browser. Folders must come before that fallback (nginx: `try_files $uri $uri/ /index.html;`): the build also writes `about/index.html`, which gives the about page its own title, description and canonical URL for search engines. Its texts are in `src/lib/page-meta.ts`. Set the `VITE_*` variables when building, since they are baked into the bundle.
