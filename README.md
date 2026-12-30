# JAGC Main Website

Node.js website for the United States Army JAGC Roblox roleplay community.

## Included
- Public Home, Mission, Units, Ranks, and Personnel sections.
- Server-side lookup of Roblox usernames and current membership/rank in main group `34475042`.
- Editing access limited to the three highest role ranks currently configured in that Roblox group.
- Public website content saved to `data.json`.
- Health endpoint at `/api/health`.

## Important: do not open the HTML file directly
Do not double-click `public/index.html` or use a `file:///...` address. The Roblox check runs on the Node.js server. The site must be started locally or deployed to a web host.

## Deploy on Render
1. Upload the contents of this ZIP to the root of a GitHub repository. The repository root must contain `package.json`, `server.js`, `data.json`, and the `public` folder.
2. In Render, create **New → Web Service** and connect that repository.
3. Choose **Node** as the runtime (not Docker).
4. Set Build Command to `npm install`.
5. Set Start Command to `npm start`.
6. Deploy. Open the public `https://...onrender.com` address Render provides.

For persistent edits, attach a Render persistent disk and set `DATA_FILE` to a file path on that disk (for example `/var/data/data.json`). The disk mount path must match the directory in `DATA_FILE`.

## Run locally
Install Node.js 18 or newer, open a terminal in this folder, then run:
```bash
npm install
npm start
```
Open `http://localhost:3000`.

## Verification limitation
This version checks the Roblox username entered against public Roblox account and group data on the server. It does **not** prove the person entering the name controls that Roblox account. For secure identity verification, add Roblox OAuth / an approved account-authentication flow before relying on this as a real access-control system. Never ask users for Roblox passwords, cookies, or authentication codes.

This is an independently operated Roblox roleplay community website, not an official U.S. Army or U.S. government website.


## Click / navigation fix
Navigation and form buttons now use a separate `public/app.js` file with explicit event listeners rather than inline click handlers. Ensure `public/app.js` is committed to GitHub along with `public/index.html`. After Render finishes deploying, hard-refresh with Ctrl+Shift+R.
