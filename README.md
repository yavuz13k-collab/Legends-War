# Legend Wars

Legend Wars is an original browser-based monster-machine arena combat prototype. It uses a side-view pseudo-2.5D presentation with depth lanes, perspective arena geometry, layered lighting, and original vector-drawn creature designs. It is inspired by the broad feel of side-view arena fighters, but does not use another game's characters, artwork, animations, sounds, or assets.

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm install
npm run check
npm test
npm start
```

Open http://localhost:3000.

## Controls

- A / D: move left and right
- W / S: move through the depth lane
- Space: jump / fly
- J: repeatable basic attack
- Q / E / R / F: four character-specific abilities
- C: guard
- V: heal (two charges per match)
- On touch devices: left joystick plus the on-screen action buttons

Matches last 180 seconds. When time expires, the fighter with more remaining health wins. The server checks movement, damage, skill cooldowns, guard and healing in online rooms.

## Current features

- Animated splash / loading screen and full-window game layout
- Solo mode against a CPU opponent
- Two-player online rooms with six-digit join codes
- Six original robot-monster fighters with unique silhouettes, different HP values (all at or below 1,700), distinct basic-attack damage, and four skills each
- Four ability cooldowns, basic attack, guard, jump and healing
- Damage hit effects, floating damage numbers, synthesized original sound effects and adjustable camera shake
- Full-window arena HUD, left-side movement joystick, right-side circular ability controls, and shared PC/touch action controls
- English default interface plus Turkish, Spanish, German and French language choices
- Graphics/effects settings
- Local browser profile, XP/levels, trophies, free season pass and earned crate inventory

## Important preview limitations

- Profile data currently saves to this browser's local storage only. It is not yet a secure online account and does not sync across devices.
- Friend search, friend requests, blocking, reporting and server-backed moderation are not implemented yet.
- Online rooms work only while the Node.js server process is running. Closing the local terminal or shutting down the PC stops that local server.
- The included Render configuration is a deployment starting point. A free sleeping service does not guarantee uninterrupted 24/7 game-server availability. Always-on hosting generally needs a continuously running paid instance. No hosting service has been deployed or paid for from this repository yet.
- Online matches have server-authoritative basic combat, but reconnect recovery, persistent database accounts and comprehensive anti-cheat still need implementation.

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

All original character names, shapes and visual effects in this project are created for Legend Wars. It does not include assets from Stickman Warriors or other third-party games.
