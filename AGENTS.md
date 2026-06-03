# AGENTS.md

## Cursor Cloud specific instructions

### Overview

Single-package React + Vite SPA (`jitsi-clone`) that uses **lib-jitsi-meet** (loaded from `alpha.jitsi.net` CDN in `index.html`) for video conferencing. There is no in-repo backend, database, or Docker stack.

### Services

| Service | Command | Notes |
|---------|---------|--------|
| Dev server | `npm run dev` | Default `http://localhost:5173` |
| Production preview | `npm run build` then `npm run preview` | `build` runs `tsc -b` first |

External dependency (required for calls): **alpha.jitsi.net** (CDN script, XMPP WebSocket, WebRTC). Outbound HTTPS/WSS must be allowed.

### Standard commands

See `README.md` and `package.json` scripts:

- **Install deps:** `npm install`
- **Lint:** `npm run lint`
- **Build:** `npm run build`
- **Dev:** `npm run dev`

There are **no automated tests** in this repository.

### Gotchas

- **No git hooks** (no Husky / pre-commit config).
- **`src/App.tsx` is legacy/unused** — routing uses `JoinPage` and `RoomPage` in `src/main.tsx`. `npm run dev` works; `npm run build` may still fail TypeScript checks on `App.tsx` until that file is fixed or removed.
- **Lint:** `eslint` may report `react-refresh/only-export-components` on `src/components/ui/button.tsx` (shadcn pattern).
- **VM / headless:** Camera/mic `NotFoundError` in the console is common without devices; the UI can still show **Status: connected** and conference controls.
- **Full A/V E2E** needs a second browser context in the same room URL plus media (real or faked).

### Hello-world smoke test

1. `npm run dev`
2. Open `http://localhost:5173`, enter a room name, click **Join Room**
3. Confirm header shows **Status: connected** and conference controls render
