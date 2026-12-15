# Cozy-Fi

Cozy-Fi is a cross-platform, retro-cozy desktop companion player for Spotify Premium. The same Electron interface and feature set run on Windows, macOS, and Linux, including Spotify search, saved music, playlists, artists, queue controls, liking, playlist creation, optional LRCLIB lyrics, a native local Spotify Connect output, compact layouts, the dockable side player, loading skeletons, pagination, custom palettes, cover-matched color themes, and optional translucent Cozy Glass surfaces.

This project is intended for personal use and source-code learning. It is not affiliated with, endorsed by, or a replacement for Spotify. Spotify's Developer Policy requires integrations to add independent value and prohibits unapproved apps from replicating or replacing Spotify's core experience.

## Preview

![Cozy-Fi home player with the Morning Lo-Fi theme](docs/screenshots/home.png)

<p align="center">
  <img src="docs/screenshots/customization.png" alt="Cozy-Fi custom color palette editor using a green Forest Café palette" width="68%">
  <img src="docs/screenshots/side-player.png" alt="Resizable Cozy-Fi side player using the custom Forest Café palette" width="27%">
</p>

The preview track, artwork, and palette names are fictional and were captured from a disconnected demo profile. No personal Spotify account or library data appears in these images.

## What Cozy-Fi is for

Cozy-Fi gives a Premium listener a focused, customizable desktop interface for their own Spotify account. It is useful when you want a small always-on-top player, a calmer library/search experience, or standalone playback without keeping the Spotify desktop application open.

- Choose Daily blend, Recently played, or Artist discoveries on Home. Artist discoveries search up to two artists from your listening history and exclude recordings already in the blend. Refresh rotates the artists when more are available.
- Use Ctrl+K (Cmd+K on Mac) for Search. Selecting a song on Home or in Search plays from that song through the remaining displayed results. Switch on Compact song rows in Settings for tighter spacing. These layout and mix choices stay on this computer.
- Search Spotify and browse saved playlists, albums, artists, liked songs, top tracks, and recent listening.
- Play through Cozy-Fi's local Spotify Connect output on Premium accounts, or use Spotify-link mode as a fallback.
- Select any playlist or album song and keep its list order for automatic advance and previous/next navigation.
- Control play/pause, seeking, volume, queue, likes, and playlist creation.
- Shuffle upcoming songs, find more music by the playing song's artists, and add, remove or reorder songs from a queue popup in either player.
- See when the device is offline or Spotify cannot be reached, while keeping the current session's queue and local theme settings.
- Open optional lyrics in either player with synchronized line highlighting, selectable timed lines, broader LRCLIB matching for alternate releases, and private local `.lrc`/`.txt` fallbacks.
- Switch between the full responsive app and a resizable, pinnable side player.
- Use Morning Lo-Fi or Soft Sunset, match the interface to the current cover, add translucent frosted/liquid-glass surfaces, enlarge the typography, or create and save custom seven-color palettes.
- Keep long libraries and result sets manageable with loading skeletons and pagination.
- Run the same source on Windows, macOS, and Linux with native build workflows for each platform.

## Quick start from source

1. Clone or download this repository.
2. Install the requirements listed below.
3. From the repository directory, run:

   ```bash
   npm ci
   npm run icon
   npm run build:librespot
   npm start
   ```

4. Complete the Spotify setup below, then connect from **MENU → Settings**.

`npm run build:librespot` compiles the pinned native playback engine for the current operating system and CPU. Generated playback binaries, local profiles, credentials, and packaged builds are intentionally excluded from the repository.

## Requirements

- Windows x64, macOS Intel/Apple Silicon, or 64-bit Linux
- Node.js 22.12 or later, Git, and a stable Rust toolchain when building from source
- Linux source builds: a C compiler, `pkg-config`, OpenSSL development headers, and ALSA development headers (for Debian/Ubuntu: `build-essential pkg-config libssl-dev libasound2-dev`)
- Spotify Premium
- A Spotify Developer app owned by a Premium account
- Your Spotify account added to that app's allowlist while the app is in Development Mode

Spotify Development Mode currently permits up to five authorized users per app. You can publish this repository's source under its MIT license, but each user/fork should configure its own Spotify Developer app and comply with Spotify's platform rules. One unrestricted public sign-in build requires the appropriate Spotify approval/quota mode.

## Spotify setup

1. Open the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) and create an app with the Web API selected.
2. Add this exact Redirect URI in the app settings:

   ```text
   http://127.0.0.1:8888/callback
   ```

3. Add the Spotify account(s) that will test the app under the app's user-management/allowlist settings.
4. Copy the app's Client ID. Cozy-Fi uses Authorization Code with PKCE, so a Client Secret is neither requested nor stored.
5. Start Cozy-Fi, open Settings, paste the Client ID, select **CONNECT**, and approve the requested Spotify permissions.
6. On the first connection only, approve the separate **local-player** authorization in the Cozy-Fi window. Use the same Premium account for both authorizations.

After that one-time setup, Cozy-Fi starts its saved local player automatically. The Spotify desktop app and a web browser can remain closed while searching, playing, pausing, seeking, changing volume, and managing the queue in Cozy-Fi.

Settings includes three playback choices:

- **Auto** attempts to register the Cozy-Fi local player. A successful registration verifies standalone/Premium capability.
- **Cozy-Fi standalone** explicitly requests the same Premium-only local-player behavior.
- **Spotify app / browser** does not start the local player. Premium listeners can choose an available Spotify Connect device and transfer playback to it from Settings, then control playback, seeking, volume, and the Cozy-Fi queue from this app; Free or restricted accounts use Spotify links until an eligible device is available.

The **Listening Device** card in Settings has two independent choices:

- **Cozy-Fi audio output** lists speakers and headphones provided by the local Rodio backend. **System default** follows the operating system; choosing a named output keeps Cozy-Fi on that device. Changing it while standalone playback is running restarts the local player briefly and tries to resume the current song at the same position.
- **Spotify Connect device** lists available Spotify devices and transfers playback to the selected unrestricted device. Moving from Cozy-Fi standalone playback switches the app to Spotify App mode so its controls continue to target the new device.

## Queue and discovery

Select a playlist or album song to start at that position and continue through its remaining songs. **QUEUE** opens the shared queue in the full app or Side Player. Use **+ QUEUE** in the library/search results, or search inside the popup, to add music. Added songs play before the remaining playlist in list order. Adding music before playback builds a queue without starting audio; choose **PLAY** when ready.

- Use each row's **×** to remove just that occurrence, **↑ / ↓** to move it, or drag it to another row. **PLAY** jumps to that queue position and keeps the songs after it.
- **SHUFFLE** mixes upcoming songs while keeping the current song. Turning it off restores the original order of the remaining songs, with manually added songs first.
- **SIMILAR** uses the song currently playing to find other tracks by its artists and collaborators. Results identify their seed song and can be added individually. This is catalog matching, not Spotify's audio-based recommendation engine.
- Changes synchronize across both windows. The queue is kept in memory for the app session; going offline does not erase it. Logout clears it. An **OFFLINE** badge is distinct from **SPOTIFY UNREACHABLE** and from an account that is not connected.

Spotify's public API has no queue removal or reordering endpoint. Cozy-Fi therefore manages the playback list for sessions started here, including sessions controlled through Spotify App mode. Add, remove, reorder, and shuffle change only the upcoming list, so the playing song continues without pausing, restarting, or rebuffering; Cozy-Fi applies the edited order at the next song boundary. Choosing **PLAY**, **NEXT**, or **PREVIOUS** changes songs immediately as expected. Native playlist playback is used until the edited order needs to take over. Longer editable lists use rolling playback windows so the API's 100-track request size does not truncate the rest of the session. Playlist loading is bounded at 10,000 items; library browsing still displays up to 500. Queues started elsewhere are available as a read-only view until Cozy-Fi adopts the active Premium track, after which add, remove, reorder, shuffle, and play-position controls are available here.

## Lyrics

Open the full player or side player and select **LYRICS**. Cozy-Fi uses [LRCLIB](https://lrclib.net/docs), which is free to access and does not require an API key or a separate user account.

- Cozy-Fi first checks LRCLIB's exact endpoint, then—when needed—ranks broader search results using title, primary/featured artist, album, and duration similarity. This covers common remaster, featured-artist, punctuation, diacritic, deluxe-edition, and alternate-title differences without showing an unrelated song's lyrics.
- A synchronized result follows playback, centers the current line, and marks it with a high-contrast **NOW** treatment. In the Side Player's standalone mode or controllable Premium Spotify App mode, select any timestamped lyric to jump playback directly to that line. Scroll manually at any time; select **FOLLOW** to return to the current line.
- A plain result remains fully scrollable when timing data is unavailable.
- For a new or missing song, select **ADD LOCAL** in the full player or **LOCAL** in the side player and choose a `.lrc` file with timestamps or a plain `.txt` file. The import is available in both lyric views and does not require an account or API key.
- Select the local button again to replace the saved lyrics or choose **Use LRCLIB instead** to remove the app's local copy. Cozy-Fi never modifies or deletes the original file you selected.
- Instrumental, unavailable, loading, retry, and rate-limit states stay inside the themed player instead of opening another app.
- Automatic line following uses Cozy-Fi's playback clock in standalone mode and in Premium Spotify App mode when an active device is controllable. Link-only Spotify App mode keeps synchronized lyrics available for manual scrolling because playback timing remains controlled by Spotify.

Lyrics are optional and are fetched only after the Lyrics tab is opened for a selected track. A lookup makes one exact request and, only if needed, up to two sequential alternate searches. Cozy-Fi sends LRCLIB only the song title, artist, album, and duration needed to find a match; it does not send Spotify tokens, the user's Spotify profile, or the Spotify Client ID. LRCLIB results are kept only in memory for the current app session. Local imports are copied into Cozy-Fi's per-user application-data folder and are never uploaded by Cozy-Fi. Availability still depends on LRCLIB's community database, so local files are the reliable fallback for very new or missing tracks.

## Side player

Open **MENU → Side Player** to switch into the compact player; the full window hides so only the side player remains. Its live Spotify artwork, timeline, play/pause, previous, and next controls use the same playback session as the full app. Select **PLAYER** or **LYRICS** in the compact header to switch between two focused modes. PLAYER restores the artwork and all compact playback controls. LYRICS uses the full Side Player body for a cleaner, larger reading view while keeping the mode switch and window actions visible. Timestamped LRCLIB or local `.lrc` lines are selectable during standalone playback or controllable Premium Spotify App mode and jump directly to that point; plain untimed lyrics and link-only Spotify App mode remain scroll-only. Use **LOCAL** to add, replace, or remove a local lyric file without returning to the full app. Drag the lower-right grip to resize it, or focus the grip and use the arrow keys. **PIN** toggles always-on-top, **FULL** (or a title-bar double-click) hides the compact window and restores the full app, and **HIDE** minimizes the side player so it can be restored from the taskbar or dock. Its size and screen position are remembered.

Morning Lo-Fi, Soft Sunset, Cover Match, Cozy Glass, enlarged type, and custom palette previews are mirrored into the side player immediately. Standalone mode and Premium Spotify App mode provide the compact transport, timeline, and queue controls; Free or restricted Spotify App mode shows the selected track with an **OPEN** action until Spotify provides an eligible active device.

Spotify removed the `product` subscription field from `GET /me` for Development Mode apps in February 2026, so Cozy-Fi cannot always read a trustworthy Free/Premium label directly. It uses capability detection instead and never treats an ordinary network error as proof that an account is Free. Spotify's current [Web API requirements](https://developer.spotify.com/documentation/web-api) also require Premium; Premium Spotify App mode remains controllable from Cozy-Fi, while Free or restricted accounts use the graceful link fallback.

The Web API refresh token stays in Electron's user-data directory only when operating-system credential encryption is available; otherwise it remains memory-only for that run. Access tokens are kept in the main process and are never exposed to page JavaScript, local storage, or child-process command arguments.

## Customization

Open **MENU → Settings** to choose a preset theme, **Cover Match**, **Cozy Glass**, or **Custom**. Cover Match samples the current Spotify artwork locally and builds an accessible palette for the full app and side player. Choose a soft gradient, vivid gradient, or solid backdrop; let brightness follow the cover or force a light/dark result; and adjust color strength from subtle to saturated. Select **SAVE PALETTE** to remember those choices. When no artwork is available, Cozy-Fi uses a calm fallback palette instead of flashing or leaving an unfinished background.

Cozy Glass adds either a softly frosted treatment or a liquid-glass treatment with rounded edges, reflective rims and soft shadows. Its tint can follow the current cover or use a stable café-light or midnight base. Background, surface and card opacity each range independently from 0–100%; backdrop blur ranges from 0–64px. Changes update both windows live and **SAVE PALETTE** remembers them. Try 20% background, 35% surfaces, 25% cards and 36px blur for a lighter glass look. Windows 11 22H2 and newer use native Acrylic or Mica, macOS uses native vibrancy, and older Windows/Linux use themed CSS glass as a fallback. The OS controls how the desktop appears behind the app; these settings change the glass tint, not the opacity of text and controls. Cozy-Fi keeps ordinary resizable windows instead of Electron's restricted fully transparent-window mode. If the operating system requests reduced transparency, surfaces become nearly opaque and backdrop blur is removed for readability.

A custom palette controls the background, surface, card, primary text, muted text, accent, and outline colors. Name the palette and select **SAVE PALETTE** to keep it locally. Saved theme settings and font-size preferences stay on that computer and update the full app and side player together.

Cover Match, Cozy Glass, and Custom themes include automatic derived hover, shadow, progress, and contrast colors. Cover Match and cover-tinted glass constrain generated text colors to accessible contrast targets, while very low-contrast custom text/accent combinations are rejected so controls remain readable. Artwork sampling is performed inside Cozy-Fi and does not call an additional palette or AI service.

## Development

```bash
npm ci
npm run icon
npm run build:librespot
npm test
npm start
```

`npm run build:librespot` builds the pinned, patched playback engine for the current operating system and CPU architecture, records its SHA-256 in `librespot-checksums.json`, and marks it executable on macOS/Linux. Native playback binaries cannot be safely cross-compiled by the packaging command: each package must be created on a matching host.

`npm test` runs JavaScript syntax checks, playback-context and queue tests, cover-color extraction/contrast tests, glass option/palette tests, expanded lyric-ranking/import/LRC parser tests, and a disconnected Electron UI smoke test at the app's minimum supported size. Queue tests cover duplicate occurrences, non-interrupting shuffle/add/remove/reorder edits, edited next-song transitions, long lists, rapid commands, stale edits and session changes. The UI smoke test exercises queue popups, search/add, similar-song results, offline indicators, Escape dismissal and the 0–100% glass range in both windows. It also checks every page, navigation, lyrics, artwork, resizing, theme synchronization and existing playback controls. On a headless Linux build machine, run it through Xvfb: `xvfb-run -a npm test`. A real Spotify integration test still requires a dedicated allowlisted Premium test account and cannot run in CI without credentials.

To create and verify an unpacked build for the current host and architecture:

```bash
npm run release:check
```

The native outputs are:

| Host | Output |
| --- | --- |
| Windows x64 | `dist/Cozy-Fi-win32-x64/Cozy-Fi.exe` |
| macOS Intel | `dist/Cozy-Fi-darwin-x64/Cozy-Fi.app` |
| macOS Apple Silicon | `dist/Cozy-Fi-darwin-arm64/Cozy-Fi.app` |
| Linux x64 | `dist/Cozy-Fi-linux-x64/Cozy-Fi` |

For an easy Windows install, build the unpacked app and run `npm run installer:windows`. The installer is written to `dist/installer-win32-x64/Cozy-Fi-Setup.exe` and creates a Start Menu/Desktop shortcut through the normal Windows installer flow. Version tags build the platform downloads, Windows installer, and `SHA256SUMS.txt` automatically in [GitHub Releases](https://github.com/alsoedgar/cozy-fi/releases/latest).

The scripts `dist:windows`, `dist:mac:intel`, `dist:mac:arm`, and `dist:linux` select an explicit target, but they still require a matching native host and playback binary. The GitHub Actions workflow in `.github/workflows/cross-platform.yml` builds and verifies all four release variants on native runners and uploads a ZIP or compressed TAR artifact.

The playback build uses the pinned librespot 0.8.0 commit and applies `patches/librespot-cozy-fi.patch`. That patch limits authorization to the `streaming` scope and keeps the authorization window inside Cozy-Fi. Every packaged app verifies its platform-specific binary against the checksum stored inside the ASAR.

The packaging command explicitly excludes local browser profiles, development notes, previous builds, and caches. The bundled playback executable must remain unpacked beside the Electron application resources. Run `npm run release:check` before sharing a binary; it rebuilds and verifies the ASAR contents, bundled playback checksum/version, and packaged UI smoke test.

The generated folders are unsigned, unpacked personal builds rather than installers. Windows SmartScreen and macOS Gatekeeper may warn about them; public release artifacts should be signed, and macOS releases should also be notarized. Linux users should keep the executable bit preserved by the `.tar.gz` artifact.

## Current Spotify constraints

- Version 1.7.0 adds direct navigation on wider windows, personalized Home mixes, compact song rows, local playback startup recovery, and continuous queues from Search.
- Version 1.6.3 makes queue editing non-interrupting. Add, remove, reorder, and shuffle update the upcoming list without restarting or pausing the current song; the edited order takes effect at the next song boundary.
- Version 1.6.2 fixes first-song playback on a newly started Cozy-Fi Player: rejected shuffle/repeat settings are retried after Play instead of aborting playback. A track restriction no longer shuts down the standalone player. If you installed 1.6.1, update using the latest release installer.
- Playback and the Spotify Web API require Premium under Spotify's current platform rules.
- Spotify's [February 2026 Development Mode migration](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide) removed the profile `product` field. Auto mode therefore detects successful standalone registration rather than guessing the subscription from missing profile data.
- Development Mode apps are limited to authorized users and are not a general consumer sign-in channel.
- Spotify's February 2026 Development Mode API no longer exposes the item list of followed playlists unless the current user owns or collaborates on them. Those playlists may appear in the library, but Cozy-Fi cannot display their rows through the API.
- The former Recommendations endpoint is not used. The Recommended area combines the user's top and recently played tracks instead.
- Spotify stopped accepting third-party developer access tokens for its private playback endpoints in August 2026. Cozy-Fi therefore performs a separate interactive local-player authorization and retains the resulting player credential for later starts.
- The local output is powered by the open-source `librespot` project, not Spotify's official Web Playback SDK. Cozy-Fi builds its default Rodio output natively for each operating system. This is a personal, unofficial playback path that Spotify can change or block. Review Spotify's terms before using or redistributing it. Spotify's official Soloist player is Linux-only as of August 23, 2026.
- Cozy-Fi can display and resume the current podcast episode, but Spotify's track-URI playback endpoint does not support selecting a queued episode; those queue entries open in Spotify.
- Library views load up to 500 items per category to avoid excessive API traffic and render them in bounded client-side pages.

## Security and privacy

- Electron runs with renderer sandboxing, context isolation, no Node integration, and a narrow preload API.
- Spotify OAuth uses PKCE plus a random state value and an exact loopback callback.
- User-controlled Spotify metadata is escaped or written with `textContent` before display.
- Cover Match downloads only the already-displayed artwork from Spotify's trusted image hosts, downsamples and analyzes it locally, and keeps extracted colors in memory. It does not send artwork or color data to a separate service.
- Cozy Glass uses local CSS and the operating system's compositor only. Cozy-Fi does not capture, inspect, store, or transmit the contents of windows visible behind its translucent surfaces.
- LRCLIB requests are made sequentially only from the sandboxed app's main process after the Lyrics tab is opened. They contain track matching metadata, never Spotify credentials, and their results are cached only in memory.
- Optional local `.lrc`/`.txt` imports are size-limited, parsed as text, and copied under Electron's per-user application-data directory. Cozy-Fi does not upload them, retain the source path, or alter the original file.
- Disconnecting deletes the locally retained Spotify refresh token and local-player credential, then stops the playback process.
- The local-player credential is written by librespot under Electron's per-user application-data directory. It is not passed on the command line and is removed by **DISCONNECT**, but librespot does not encrypt that cache file itself. Protect your operating-system account and do not share the app-data folder.
- On Linux, Cozy-Fi refuses to persist the Web API refresh token when Electron only offers the insecure `basic_text` backend. Install and unlock a supported Secret Service/KWallet keyring for persistent sign-in; otherwise the token stays memory-only for that run.
- See [PRIVACY.md](PRIVACY.md) before sharing a build with another tester.

## License

Cozy-Fi source code is available under the [MIT License](LICENSE). Native `librespot` binaries, Spotify content, Spotify marks, album artwork, metadata, and lyrics are governed by their own licenses and terms and are not relicensed by this repository. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for playback-engine details and the external lyrics-service notice.
