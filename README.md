# Legend Wars

Legend Wars is a lightweight browser-based 2.5D arena prototype with six original non-human creatures, character-specific attacks and powers, a local CPU opponent, progression, unlocks, free crates, and a two-player room-code multiplayer server.

## Requirements
- Node.js 20 or newer
- npm
- A modern browser

## Run locally
```bash
npm install
npm run check
npm test
npm start
```
Open http://localhost:3000.

## Online rooms
1. Start the server with `npm start`.
2. Open the game in two browser windows or on two devices that can reach the server.
3. The first player selects **Çevrimiçi** and creates a room.
4. Share the six-digit code with the second player.
5. The second player enters the code and joins.

For friends on different networks, deploy the Node.js app to a host that supports persistent WebSocket connections. The included `render.yaml` is a starting point for deployment. Use the deployed URL on both devices. Static-only hosting such as GitHub Pages cannot run the Socket.IO server.

## Controls
- WASD or arrow keys: move
- F or Space: normal attack
- E: character special power
- Escape: return to menu

## Creatures
| Creature | Rarity | Signature power |
| --- | --- | --- |
| Mizu | Ender | Bubble Wave |
| Brik | Super Ender | Crystal Shield |
| Pyro | Ender | Ember Pulse |
| Mossback | Super Ender | Sticky Field |
| Zeph | Legendary | Wind Ring |
| Wisp | Legendary | Ghost Clone |

## Project status
This is the first playable foundation, not a finished commercial game. Character art is drawn with Canvas shapes so it stays lightweight and does not rely on missing image files. The arena uses perspective, layered scenery, shadows and depth scaling for its 2.5D presentation.

The first version includes a basic server-authoritative room simulation and helper tests. Before public launch, add persistent accounts, reconnect recovery, stronger server-side input rate limits, detailed collision testing, and broader browser/device tests.

## Scripts
- `npm start`: start the web and multiplayer server
- `npm test`: run helper tests
- `npm run check`: parse-check the JavaScript files

## License
Personal learning project. Add a license before redistributing the project.
