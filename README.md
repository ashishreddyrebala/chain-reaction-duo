# Chain Reaction Duo

A small, phone-friendly, two-player online Chain Reaction game.

## What is included
- 9 rows × 6 columns (portrait-friendly)
- Two players in a private six-digit room
- Shareable invite
- Server-validated turns and moves
- Chain reactions and cell ownership changes
- Rematch button

## Run locally
You need Node.js 18 or newer.

```bash
npm install
npm start
```

Open http://localhost:3000 in a browser. For two-device testing on the same Wi-Fi, open the computer's local IP address on both devices.

## Free online deployment (Render + GitHub)
You can do this from a phone browser, although uploading a ZIP to GitHub is easier in desktop mode.

1. Create/sign in to GitHub and create a new repository named `chain-reaction-duo`.
2. Upload the files and folders from this project ZIP to the repository. Keep `server.js`, `package.json`, and the `public` folder at the repository root.
3. Create/sign in to Render.
4. Choose **New** → **Web Service**, connect the GitHub repository.
5. Set:
   - Runtime: Node
   - Build command: `npm install`
   - Start command: `npm start`
6. Deploy. Render will provide a public `https://...onrender.com` URL.
7. Open that URL on your phone, create a room, and share the invite with your friend.

Free hosting availability and sleep/usage limits can change. A free service may take a short time to wake after being idle. If the host asks for a payment method or paid plan, do not approve it unless you choose to.

## Important
- No player account or database is required.
- The room exists in server memory. If the server restarts, active games/rooms are lost.
- This starter version does not yet support reconnecting a disconnected player into their previous seat.
- Keep the game fair: the server validates turns and legal moves.
