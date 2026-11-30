# Legend Wars

Legend Wars is an original browser-based arena fighter. The battle renderer uses smooth, faceless stick-fighter line art with a pseudo-2.5D arena, five selectable map palettes, animated limb poses, glowing attack trails, synthesized character sounds and optional random hazard maps. It takes broad inspiration from the arena-fighter genre without copying another game's fighters, art, sounds or assets.

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm install
npm run check
npm test
npm start
```

Open http://localhost:3000. The browser loads the game as ES modules from `src/`.

## Source layout

- `src/game.js`: browser entry point, match lifecycle, canvas rendering and networking
- `src/player.js`: fighter creation, movement input and physics
- `src/enemy.js`: bot selection, spacing, guarding, healing and attack decisions
- `src/ui.js`: touch controls, key-binding UI and safe SVG DOM rendering
- `src/config.js`: language strings, storage keys, defaults and validated settings

The HTML remains in `index.html` and loads one module entry point. The Node server and Cloudflare asset-sync script expose only approved browser modules. Saved profile/settings are validated before use, and fighter SVGs are rebuilt through an element/attribute allowlist rather than assigned to `innerHTML`.

## Play with friends from your own PC (temporary public link)

Your PC hosts the Node.js game server. Friends can join while your PC, the game server window, and the Cloudflare Quick Tunnel window are all running.

1. Download the Windows 64-bit `cloudflared` executable from the official [Cloudflare downloads page](https://developers.cloudflare.com/tunnel/downloads/).
2. Rename the downloaded file to `cloudflared.exe`.
3. Put `cloudflared.exe` in the same folder as `ARKADASLARLA_BASLAT.bat`.
4. Download the repository ZIP from GitHub and extract it.
5. Double-click `ARKADASLARLA_BASLAT.bat`.
6. Copy the temporary `https://....trycloudflare.com` address printed in the tunnel window and share it privately with friends.
7. In the game, create an online room and share the six-digit room code. Friends open the URL, choose Online Duel, and enter the room code.

Keep the game server and tunnel windows open. Stop the tunnel with Ctrl+C and close the game server window to end access. Your PC must stay on and connected to the Internet. A new temporary URL is generated when you start a new Quick Tunnel.

**Privacy and safety:** anyone who receives the temporary URL can open the game while the tunnel is running. Share it only with friends you trust; do not post it publicly. The Node server serves only the game page and browser assets, not repository files or server source.

Quick Tunnels are intended for temporary previews, do not provide an uptime guarantee, and use a new hostname each time. This setup is not a permanent public website.

## Controls

- A / D: move left and right
- W / S: move through the depth lane
- Space: jump / fly
- J: repeatable basic attack
- Q / E / R / F: four character-specific abilities
- C: guard
- V: heal (three charges per match)
- On touch devices: left joystick plus the on-screen action buttons

Matches last 180 seconds. When time expires, the fighter with more remaining health wins. The server checks movement, damage, skill cooldowns, guard and healing in online rooms.

## Current features

- Animated “EĞLENCESİNE :D” intro, custom app icon, loading progress and a redesigned fighter-centred home screen
- Five selectable arenas plus a fun mode with random damaging hazards
- In-game earned gold, gems, XP, crates and unlockable fighter costumes
- Solo mode against a CPU opponent
- Two-player online rooms with six-digit join codes
- Six original slim, faceless stick fighters with distinct silhouettes, individual voice pitches, different HP values (all at or below 1,700), distinct basic-attack damage, and four skills each
- Four ability cooldowns, basic attack, guard, jump and healing
- Individual attack poses, travelling projectile/slash trails, impact flashes, floating damage numbers, synthesized hit/hurt/super sounds, a two-second charged super, visible cooldown timers and adjustable camera shake
- Full-window arena HUD, left-side movement joystick, right-side circular ability controls, and shared PC/touch action controls
- English default interface plus Turkish, Spanish, German and French language choices
- Graphics/effects settings with lower mobile canvas resolution, capped particles and adaptive render rate
- Local browser profile, XP/levels, trophies, free season pass and earned crate inventory

## Important preview limitations

- Profile data currently saves to this browser's local storage only. It is not yet a secure online account and does not sync across devices.
- Friend search, friend requests, blocking, reporting and server-backed moderation are not implemented yet.
- Online rooms work only while the Node.js server process is running. Closing the local terminal or shutting down the PC stops that local server.
- The included Render configuration is a deployment starting point. A free sleeping service does not guarantee uninterrupted 24/7 game-server availability. Always-on hosting generally needs a continuously running paid instance. No hosting service has been deployed or paid for from this repository yet.
- Online matches have server-authoritative basic combat, but reconnect recovery, persistent database accounts and comprehensive anti-cheat still need implementation.

## Android app (APK)

The Android package is built from the same game source with Capacitor. The GitHub Actions workflow creates an installable **debug APK** and publishes it as the `legend-wars-android-debug` artifact. Open the repository's Actions tab, select **Build Android APK**, open the latest successful run, and download its artifact ZIP. Extract it to find `app-debug.apk`.

The APK includes the game and supports solo play offline. Online rooms require the Cloudflare Worker to be deployed first. An adult who manages the Cloudflare account should deploy the Worker using the steps below, then add the resulting HTTPS Worker origin as the repository Actions variable `LEGEND_WARS_SERVER_URL` (for example, the actual `https://<your-worker>.<your-subdomain>.workers.dev` address). Re-run the Android workflow after setting the variable so the APK knows where to open its secure WebSocket connection. No account password or API token belongs in the repository or chat.

The debug APK is suitable for testing and manual installation, not a final Play Store release. A separately managed signing key is required for a distributable release build. The APK has not been physically tested on every Android device.

## Free Cloudflare deployment

The repository includes a Cloudflare Workers deployment using a hibernatable Durable Object for real-time WebSocket rooms. The Worker serves the static game from `public/`; the build sync script copies the current root game files there before deployment.

**An adult must own and operate the Cloudflare account and approve the GitHub connection. Do not put account passwords or API tokens in this repository or in chat.**

1. In the adult's Cloudflare dashboard, open **Workers & Pages** and choose **Create application**.
2. Choose **GitHub**, authorize the GitHub connection, and select `yavuz13k-collab/Legends-War`.
3. Set the root directory to `/`.
4. Set the build command to:

   ```bash
   npm install && npm run sync:cloudflare
   ```

5. Set the deploy command to:

   ```bash
   npx --yes wrangler@latest deploy
   ```

6. Save and deploy. The Wrangler config already names the Worker `legend-wars`, binds the `GameRooms` Durable Object, and creates its SQLite-backed namespace.
7. Open the generated `workers.dev` address. Add `/health` to the address to verify the Worker responds with `ok: true`.

Cloudflare's Git integration can redeploy after later pushes to the connected branch. The static asset sync runs before each deployment so the published files stay aligned with the root files.

### Free-tier limits

This is a free-tier setup, not unlimited capacity or a paid uptime guarantee. Current published free limits include 100,000 Worker requests per day. Durable Objects on the Free plan include 100,000 requests per day and 13,000 GB-seconds per day; WebSocket messages count toward Durable Object requests. The app sends online input at about 15 updates per second per player. A full three-minute match with two connected players can therefore use roughly 5,400 WebSocket messages, before other activity. Actual capacity can be lower, and when a free quota is reached, further operations of that type fail until the quota resets.

The Durable Object uses WebSocket Hibernation so it can sleep between messages without intentionally closing connected clients. This avoids an always-running Node process on the home PC, but it does not mean unlimited background processing.

### Cloudflare preview limitations

- The Worker handles online rooms and static hosting; the existing Node/Socket.IO server remains for local development.
- Profile data is still local to each browser. Persistent cross-device accounts and friends are not included.
- Rooms exist only while their WebSocket participants remain connected. Reconnecting after a network drop is not yet fully supported.
- The deployment uses one shared room Durable Object for this early prototype. It is suitable for small-scale testing, not a large public launch.
- The online match path has not been verified with two live browsers on the deployed Cloudflare URL yet.

## Checks

```bash
npm run check
npm test
```

GitHub Actions runs these checks on each push to the main branch.

## Copyright

All character designs, SVG previews, animations, effects and synthesized sounds in this project are original. The fighters are genre-inspired faceless stick figures, not copies of Stickman Warriors or other third-party games.
