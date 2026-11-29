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

## Checks

```bash
npm run check
npm test
```

GitHub Actions runs these checks on each push to the main branch.

## Copyright

All original character names, shapes and visual effects in this project are created for Legend Wars. It does not include assets from Stickman Warriors or other third-party games.
