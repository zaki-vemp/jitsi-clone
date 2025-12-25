# Jitsi Clone (lib-jitsi-meet + Vite + React)

Minimal custom UI client using **lib-jitsi-meet** (event-based, low-level) to join a room on the public **alpha.jitsi.net** testing infrastructure.

## Run locally

```bash
npm install
npm run dev
```

Then open the URL printed by Vite.

## How it works (high level)

- `JitsiMeetJS.init()` is called **exactly once** via `initJitsiOnce()`.
- A `JitsiConnection` is created with:
  - `serviceUrl: wss://alpha.jitsi.net/xmpp-websocket`
  - `hosts.domain: alpha.jitsi.net`
  - `hosts.muc: conference.alpha.jitsi.net`
- After `CONNECTION_ESTABLISHED`, the app creates a conference (`connection.initJitsiConference(roomName)`), registers event listeners, and calls `conference.join()`.
- Tracks are attached to DOM nodes via `track.attach(element)` in `src/components/VideoPlayer.tsx` (no `src={track}` rendering).

## Notes / limitations

- **npm `lib-jitsi-meet` is deprecated** as a distribution channel (the package installs but is marked deprecated). For production apps, use the official recommended distribution approach from Jitsi (consume/build from source or use the official hosted bundle). This repo keeps npm usage to match the exercise constraints.
- Some environments may require additional browser polyfills. This project uses `vite-plugin-node-polyfills` to provide `process`/`Buffer`.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
