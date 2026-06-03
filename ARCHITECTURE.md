# Jitsi Clone - Video Conferencing Application

A fully functional video conferencing application built with React, Vite, TailwindCSS, and lib-jitsi-meet, connecting to the public Jitsi testing infrastructure (alpha.jitsi.net). https://jitsi.github.io/lib-jitsi-meet/

---

## Table of Contents

1. [Tech Stack](#tech-stack)
2. [Project Structure](#project-structure)
3. [Architecture Overview](#architecture-overview)
4. [Core Components](#core-components)
5. [State Management](#state-management)
6. [Jitsi Integration](#jitsi-integration)
7. [Features](#features)
8. [Key Implementation Details](#key-implementation-details)
9. [Known Considerations](#known-considerations)
10. [How to Run](#how-to-run)
11. [Future Improvements](#future-improvements)

---

## Tech Stack

| Technology | Version | Purpose |
|------------|---------|---------|
| **Vite** | 7.3.0 | Build tool and dev server |
| **React** | 19.x | UI framework |
| **TypeScript** | 5.x | Type safety |
| **TailwindCSS** | 4.x | Styling (uses new v4 syntax with `@theme`, `@plugin`) |
| **Zustand** | 5.x | Global state management |
| **React Router DOM** | 7.x | Client-side routing |
| **shadcn/ui** | - | UI component library (Button, Dialog, Input, Label) |
| **lucide-react** | - | Icons |
| **lib-jitsi-meet** | CDN | Jitsi WebRTC library (loaded via script tag) | 


---

## Project Structure

```
jitsi-clone/
├── index.html                 # Entry HTML with lib-jitsi-meet script
├── package.json
├── vite.config.ts             # Vite config with node polyfills
├── tailwind.config.ts         # TailwindCSS configuration
├── tsconfig.json              # TypeScript config
├── components.json            # shadcn/ui configuration
├── public/
└── src/
    ├── main.tsx               # App entry point with routing
    ├── index.css              # TailwindCSS v4 styles and theme
    │
    ├── pages/
    │   ├── JoinPage.tsx       # Landing page with room input
    │   └── RoomPage.tsx       # Video conference room
    │
    ├── components/
    │   ├── ControlBar.tsx     # Mute/video/screen share/view toggle controls
    │   ├── VideoGrid.tsx      # Tile and Spotlight view layouts
    │   ├── VideoPlayer.tsx    # Attaches Jitsi tracks to DOM elements
    │   ├── ParticipantAvatar.tsx  # Avatar shown when video is muted
    │   ├── JoinDialog.tsx     # (Legacy) Dialog for joining rooms
    │   └── ui/                # shadcn/ui components
    │       ├── button.tsx
    │       ├── dialog.tsx
    │       ├── input.tsx
    │       └── label.tsx
    │
    ├── jitsi/
    │   ├── jitsiClient.ts     # Wrapper for JitsiMeetJS global
    │   ├── store.ts           # Zustand store for all Jitsi state
    │   └── types.ts           # TypeScript type definitions
    │
    ├── lib/
    │   ├── room.ts            # Room name normalization utilities
    │   └── utils.ts           # General utilities (cn function)
    │
    └── assets/                # Static assets
```

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                         Browser                                  │
├─────────────────────────────────────────────────────────────────┤
│  index.html                                                      │
│  └── <script src="alpha.jitsi.net/libs/lib-jitsi-meet.min.js">  │
│  └── <div id="root">                                            │
│       └── React App                                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────────────┐  │
│  │  JoinPage   │───▶│  RoomPage   │◀──▶│   Zustand Store     │  │
│  └─────────────┘    └─────────────┘    │   (useJitsiStore)   │  │
│                            │           └──────────┬──────────┘  │
│                            ▼                      │              │
│                     ┌─────────────┐               │              │
│                     │  VideoGrid  │               │              │
│                     └──────┬──────┘               │              │
│                            │                      ▼              │
│              ┌─────────────┼─────────────┐  ┌──────────────┐    │
│              ▼             ▼             ▼  │ jitsiClient  │    │
│        ┌──────────┐ ┌──────────┐ ┌────────┐└──────┬───────┘    │
│        │VideoPlayer│ │ControlBar│ │Avatar │       │            │
│        └──────────┘ └──────────┘ └────────┘       ▼            │
│                                            ┌──────────────┐     │
│                                            │ JitsiMeetJS  │     │
│                                            │   (global)   │     │
│                                            └──────┬───────┘     │
└───────────────────────────────────────────────────┼─────────────┘
                                                    │
                                                    ▼
                                          ┌─────────────────┐
                                          │ alpha.jitsi.net │
                                          │  (XMPP/WebRTC)  │
                                          └─────────────────┘
```

---

## Core Components

### 1. `src/main.tsx` - Application Entry

```tsx
// Sets up React Router with two routes:
// - "/" → JoinPage (room name input)
// - "/:roomName" → RoomPage (video conference)

<BrowserRouter>
  <Routes>
    <Route path="/" element={<JoinPage />} />
    <Route path="/:roomName" element={<RoomPage />} />
  </Routes>
</BrowserRouter>
```

### 2. `src/pages/JoinPage.tsx` - Landing Page

**Purpose:** Allows users to enter a room name and join a conference.

**Key Features:**
- Text input for room name
- Normalizes room names using `getBackendSafeRoomName()` for URL safety
- Navigates to `/:roomName` on submit

**State:** Local only (no Zustand)

### 3. `src/pages/RoomPage.tsx` - Conference Room

**Purpose:** The main video conferencing interface.

**Key Features:**
- Connects to Jitsi on mount
- Joins the room specified in URL params
- Manages view mode state (tile vs spotlight)
- Handles hangup and navigation back to join page

**Props from Zustand Store:**
```tsx
const status = useJitsiStore((s) => s.connectionStatus)
const error = useJitsiStore((s) => s.error)
const localTracks = useJitsiStore((s) => s.localTracks)
const screenShareTrack = useJitsiStore((s) => s.screenShareTrack)
const remoteParticipants = useJitsiStore((s) => s.remoteParticipants)
const isAudioMuted = useJitsiStore((s) => s.isAudioMuted)
const isVideoMuted = useJitsiStore((s) => s.isVideoMuted)
const isScreenSharing = useJitsiStore((s) => s.isScreenSharing)
```

**Actions Used:**
- `connect()` - Establish XMPP connection
- `joinRoom(roomName)` - Join a conference room
- `leaveRoom()` - Leave the conference
- `disconnect()` - Close connection
- `toggleAudio()` - Mute/unmute microphone
- `toggleVideo()` - Enable/disable camera
- `toggleScreenShare()` - Start/stop screen sharing

### 4. `src/components/VideoGrid.tsx` - Video Layout

**Purpose:** Renders participant videos in either Tile or Spotlight view.

**Props:**
```tsx
type Props = {
  localTracks: unknown[]
  screenShareTrack?: JitsiTrack
  remoteParticipants: Record<string, Participant>
  viewMode: 'tile' | 'spotlight'
  isVideoMuted: boolean
  isAudioMuted: boolean
}
```

**View Modes:**

#### Tile View
- Grid layout with equal-sized participant tiles
- Responsive columns: 1 col (mobile) → 2 cols (tablet) → 3 cols (desktop)
- All participants visible at once

#### Spotlight View
- One large main video (prioritizes: screen share → remote participant → local)
- Sidebar with all participant thumbnails
- Responsive: vertical sidebar on desktop, horizontal strip on mobile
- Blue ring highlights the spotlighted participant in sidebar
- Screen shares automatically become the spotlight

**Sub-components:**
- `TileView` - Grid layout renderer
- `SpotlightView` - Main + sidebar layout
- `ParticipantCard` - Individual participant tile
- `NameBadge` - Name label with mute indicator

### 5. `src/components/VideoPlayer.tsx` - Track Renderer

**Purpose:** Attaches Jitsi media tracks to HTML video/audio elements.

**Props:**
```tsx
type Props = {
  track?: unknown           // Jitsi track object
  className?: string
  muted?: boolean          // For local audio (prevent echo)
  displayName?: string     // For avatar
  showAvatar?: boolean     // Show avatar when video off
  isVideoMuted?: boolean   // Video mute state
}
```

**Key Implementation:**
```tsx
useEffect(() => {
  const t = track as TrackLike
  if (!t?.attach) return
  
  const kind = t.getType?.() ?? 'video'
  const el = kind === 'audio' ? audioRef.current : videoRef.current
  
  t.attach(el)  // Jitsi's method to connect track to DOM
  
  return () => {
    t.detach?.(el)  // Cleanup on unmount
  }
}, [track])
```

**Behavior:**
- Audio tracks → hidden `<audio>` element
- Video tracks with `showAvatar` and muted → `<ParticipantAvatar>`
- Video tracks active → `<video>` element

### 6. `src/components/ParticipantAvatar.tsx` - Muted Placeholder

**Purpose:** Displays a colorful avatar when participant's video is off.

**Features:**
- Generates initials from display name
- Assigns consistent color based on name hash
- Shows "Camera off" indicator
- Fallback user icon if no name

**Color Generation:**
```tsx
function getAvatarColor(name?: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  const colors = ['bg-blue-600', 'bg-green-600', ...]
  return colors[Math.abs(hash) % colors.length]
}
```

### 7. `src/components/ControlBar.tsx` - Meeting Controls

**Purpose:** Bottom control bar with all meeting actions.

**Props:**
```tsx
type Props = {
  isAudioMuted: boolean
  isVideoMuted: boolean
  isScreenSharing: boolean
  viewMode: ViewMode
  onToggleAudio: () => void
  onToggleVideo: () => void
  onToggleScreenShare: () => void
  onToggleViewMode: () => void
  onHangup: () => void
}
```

**Buttons:**
| Button | Icon | States |
|--------|------|--------|
| Mute/Unmute | Mic / MicOff | Red when muted |
| Video | Video / VideoOff | Red when off |
| Screen Share | ScreenShare / ScreenShareOff | Highlighted when sharing |
| View Toggle | LayoutGrid / Focus | Shows opposite view option |
| Leave | PhoneOff | Always red (destructive) |

---

## State Management

### `src/jitsi/store.ts` - Zustand Store

The central state management for all Jitsi-related data.

**State Shape:**
```tsx
type JitsiState = {
  // Initialization
  inited: boolean
  connectionStatus: 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error'
  error?: string

  // Jitsi objects (opaque references)
  connection?: JitsiConnection
  conference?: JitsiConference

  // Local media
  localTracks: JitsiTrack[]
  screenShareTrack?: JitsiTrack

  // Remote participants
  remoteParticipants: Record<string, Participant>

  // UI state
  isAudioMuted: boolean
  isVideoMuted: boolean
  isScreenSharing: boolean

  // Actions
  actions: {
    init: () => void
    connect: (opts?: Partial<ConnectionOptions>) => void
    disconnect: () => void
    joinRoom: (roomName: string) => void
    leaveRoom: () => void
    ensureLocalTracks: () => Promise<void>
    toggleAudio: () => void
    toggleVideo: () => void
    toggleScreenShare: () => Promise<void>
  }
}
```

**Participant Type:**
```tsx
type Participant = {
  id: string
  displayName?: string
  tracks: {
    audio?: JitsiTrack
    video?: JitsiTrack
    screenShare?: JitsiTrack
  }
  isAudioMuted?: boolean
  isVideoMuted?: boolean
}
```

### Key Store Actions

#### `connect(opts?)`
1. Calls `initJitsiOnce()` to initialize JitsiMeetJS
2. Creates XMPP connection to `wss://alpha.jitsi.net/xmpp-websocket`
3. Registers event listeners for connection state
4. Sets `connectionStatus` to 'connecting' → 'connected'

#### `joinRoom(roomName)`
1. Requires active connection
2. Creates conference via `initConference()`
3. Registers conference event listeners:
   - `CONFERENCE_JOINED` - Log join
   - `USER_JOINED` - Add to `remoteParticipants`
   - `USER_LEFT` - Remove from `remoteParticipants`
   - `TRACK_ADDED` - Add track to participant (handles screen share detection)
   - `TRACK_REMOVED` - Remove track from participant
4. Calls `conference.join()`
5. Creates local tracks and adds them to conference

#### `toggleScreenShare()`
```tsx
async toggleScreenShare() {
  if (existingScreenShare) {
    // Stop: remove from conference, dispose track
    conference.removeTrack(existingScreenShare)
    existingScreenShare.dispose()
    set({ screenShareTrack: undefined, isScreenSharing: false })
  } else {
    // Start: create desktop track, add to conference
    const tracks = await createLocalTracks({ devices: ['desktop'] })
    conference.addTrack(tracks[0])
    // Listen for browser stop event
    tracks[0].addEventListener('local_track_stopped', () => {
      set({ screenShareTrack: undefined, isScreenSharing: false })
    })
    set({ screenShareTrack: tracks[0], isScreenSharing: true })
  }
}
```

#### Track Type Detection
```tsx
const upsertRemoteTrack = (track) => {
  const trackType = track.getType()  // 'audio' | 'video'
  const videoType = track.getVideoType()  // 'camera' | 'desktop' | undefined
  
  let kind = trackType
  if (trackType === 'video' && videoType === 'desktop') {
    kind = 'screenShare'  // It's a screen share!
  }
  
  // Store under participant.tracks[kind]
}
```

---

## Jitsi Integration

### `src/jitsi/jitsiClient.ts` - JitsiMeetJS Wrapper

**Why a wrapper?**
- lib-jitsi-meet exposes a global `window.JitsiMeetJS`
- TypeScript needs typed access
- Ensures single initialization

**Key Functions:**

```tsx
// Get the global with type safety
function getJitsiMeetJS(): JitsiMeetJSType

// Initialize once (safe to call multiple times)
function initJitsiOnce(): void

// Create XMPP connection
function createConnection(token: string | null, options: ConnectionOptions): JitsiConnection

// Create local audio/video/desktop tracks
function createLocalTracks(params: {
  devices: Array<'audio' | 'video' | 'desktop'>
}): Promise<JitsiTrack[]>

// Initialize a conference on a connection
function initConference(
  connection: unknown,
  roomName: string,
  confOptions: Record<string, unknown>
): JitsiConference
```

### Connection Options (alpha.jitsi.net)

```tsx
const DEFAULT_ALPHA_OPTIONS: ConnectionOptions = {
  serviceUrl: 'wss://alpha.jitsi.net/xmpp-websocket',
  hosts: {
    domain: 'alpha.jitsi.net',
    muc: 'conference.alpha.jitsi.net',
  },
  clientNode: 'http://jitsi.org/jitsimeet',
}
```

### Loading lib-jitsi-meet

**IMPORTANT:** The npm package `lib-jitsi-meet@1.0.6` is broken (BlobBuilder crash). Instead, load from CDN:

```html
<!-- index.html -->
<head>
  <script src="https://alpha.jitsi.net/libs/lib-jitsi-meet.min.js"></script>
</head>
```

This must load BEFORE the React app bundles.

---

## Features

### 1. Room-based Video Conferencing
- URL-based rooms (`/my-meeting-room`)
- Backend-safe room name normalization
- Multiple participants support

### 2. Audio/Video Controls
- Mute/unmute microphone
- Enable/disable camera
- Visual indicators for mute state (red buttons, icons)

### 3. Screen Sharing
- Share entire screen or window
- Automatic detection of remote screen shares
- Browser stop button support

### 4. View Modes
- **Tile View:** Equal-sized grid of all participants
- **Spotlight View:** One large video + sidebar thumbnails
- Automatic spotlight on screen shares

### 5. Avatars for Muted Video
- Colorful avatar circles with initials
- "Camera off" indicator
- No more black screens

### 6. Responsive Design
- Mobile-first approach
- Horizontal thumbnail strip on mobile
- Vertical sidebar on desktop

---

## Key Implementation Details

### Room Name Normalization (`src/lib/room.ts`)

```tsx
export function getBackendSafeRoomName(raw?: string): string | null {
  if (!raw) return null
  
  // 1. Decode any existing encoding
  let decoded = raw
  try {
    decoded = decodeURIComponent(raw)
  } catch {}
  
  // 2. NFKC normalize (Unicode normalization)
  decoded = decoded.normalize('NFKC')
  
  // 3. Lowercase
  decoded = decoded.toLowerCase()
  
  // 4. Encode for URL safety
  let encoded = encodeURIComponent(decoded)
  
  // 5. Lowercase again (encodeURIComponent uses uppercase hex)
  encoded = encoded.toLowerCase()
  
  return encoded || null
}
```

### Track Attachment Pattern

Jitsi tracks must be attached to DOM elements:

```tsx
// VideoPlayer.tsx
useEffect(() => {
  const track = ...
  const videoEl = videoRef.current
  
  track.attach(videoEl)  // Jitsi handles MediaStream attachment
  
  return () => {
    track.detach(videoEl)  // Cleanup
  }
}, [track])
```

### Preventing Audio Echo

Local audio tracks must be muted in the `<audio>` element:

```tsx
<VideoPlayer track={localAudio} muted className="hidden" />
```

The track is still sent to other participants, but not played locally.

### Vite Node Polyfills

lib-jitsi-meet requires Node.js globals. Configure in `vite.config.ts`:

```tsx
import { nodePolyfills } from 'vite-plugin-node-polyfills'

export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      include: ['process', 'buffer'],
      globals: { process: true, Buffer: true },
    }),
  ],
})
```

---

## Known Considerations

### 1. lib-jitsi-meet Loading
- Must use CDN script, not npm package
- Script must load before React app
- Global `window.JitsiMeetJS` is checked at runtime

### 2. TypeScript Types
- lib-jitsi-meet has no official types
- Using `unknown` with type assertions
- `TrackLike`, `ConferenceLike`, `ConnectionLike` for internal typing

### 3. TailwindCSS v4 Syntax
- Uses new `@theme`, `@plugin`, `@custom-variant` directives
- VS Code may show CSS lint errors (safe to ignore)
- Requires `@tailwindcss/postcss` plugin

### 4. alpha.jitsi.net
- Public testing server
- May have usage limits
- Good for development, consider self-hosting for production

---

## How to Run

### Development

```bash
# Install dependencies
npm install

# Start dev server
npm run dev
```

Open http://localhost:5173

### Production Build

```bash
# Build
npm run build

# Preview build
npm run preview
```

### Testing a Call

1. Open http://localhost:5173
2. Enter a room name (e.g., "test-room")
3. Click "Join Room"
4. Open another browser/tab with the same URL
5. Both participants should see each other

---

## Future Improvements

### Suggested Enhancements

1. **Chat:** Add text chat using Jitsi's data channels
2. **Participant List:** Sidebar showing all participants with controls
3. **Raise Hand:** Reaction/hand raise feature
4. **Recording:** Local or server-side recording
5. **Virtual Backgrounds:** Using TensorFlow.js body segmentation
6. **Noise Suppression:** Using RNNoise or similar
7. **Breakout Rooms:** Sub-conferences for smaller groups
8. **Waiting Room:** Host approval before joining
9. **Display Name:** Let users set their name before joining
10. **Audio/Video Settings:** Device selection UI

### Code Improvements

1. **Error Handling:** More granular error states and retry logic
2. **Reconnection:** Automatic reconnect on connection drop
3. **Testing:** Add unit and integration tests
4. **Accessibility:** Keyboard navigation, screen reader support
5. **Performance:** Optimize re-renders with memo/useMemo
6. **PWA:** Add service worker for offline support

---

## File Quick Reference

| File | Purpose |
|------|---------|
| `index.html` | lib-jitsi-meet CDN script |
| `vite.config.ts` | Node polyfills config |
| `src/main.tsx` | Routing setup |
| `src/pages/JoinPage.tsx` | Room name input |
| `src/pages/RoomPage.tsx` | Main conference UI |
| `src/components/VideoGrid.tsx` | Tile/Spotlight layouts |
| `src/components/VideoPlayer.tsx` | Track→DOM attachment |
| `src/components/ParticipantAvatar.tsx` | Muted video placeholder |
| `src/components/ControlBar.tsx` | Meeting controls |
| `src/jitsi/store.ts` | Zustand state management |
| `src/jitsi/jitsiClient.ts` | JitsiMeetJS wrapper |
| `src/jitsi/types.ts` | TypeScript types |
| `src/lib/room.ts` | Room name normalization |

---

## Contributing

When making changes:

1. **State changes:** Update `src/jitsi/store.ts`
2. **New UI:** Add to `src/components/`
3. **New pages:** Add to `src/pages/` and update routing in `main.tsx`
4. **Jitsi API changes:** Update `src/jitsi/jitsiClient.ts`
5. **Types:** Update `src/jitsi/types.ts`

Always run `npm run build` to verify TypeScript compilation before committing.

---

*Last updated: December 25, 2025*
