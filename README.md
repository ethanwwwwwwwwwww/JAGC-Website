# JAGC Main Website

Public visitors can view the site only. All database editing fields, add/delete controls, Save changes, backup import/export, and print controls stay hidden until an administrator successfully verifies. Verified administrators can edit every database section: High Command ranks, Investigative Branch ranks, Legal Branch ranks, personnel, and cases. The server also rejects write requests without a valid admin session and rechecks Roblox group membership and top-five rank on every save.

Render: Node runtime, build `npm install`, start `npm start`, root directory blank.

## Reusable administrator codes
In Render > Environment, create `JAGC_ADMIN_CODES` with a JSON object mapping each authorized Roblox username to a unique random private code of at least 24 characters. Example format (replace the placeholder):

```json
{"RCLrealistic":"REPLACE_WITH_A_PRIVATE_RANDOM_CODE_32_CHARS_OR_MORE"}
```

Codes are reusable, tied to usernames, and are not consumed after use. Every login checks the code and current JAGC membership/top-five rank. Every save rechecks the current group status; leaving the group or dropping below the top five revokes access. Login sessions expire after five minutes and can be renewed with the same code. Keep codes only in Render Environment settings, never in GitHub or browser files. A code posted in chat should be replaced with a fresh private code.

Username plus code is not Roblox OAuth and does not independently prove account ownership. For persistent website data across Render restarts, attach a persistent disk and set `DATA_FILE` to a path on it (for example `/var/data/data.json`).


## Full website editing (administrator only)
After an administrator verifies, the website wording becomes directly editable: click headings, paragraphs, list items, labels, and navigation/channel names and type the replacement. The five theme color pickers change the header, secondary, accent, page background, and main text colors. These settings are saved with the shared database when Save changes is used (and autosave runs after edits). Public visitors remain view-only. The page/tab destination IDs are kept fixed so renaming a channel does not break navigation.

## Automatic daily Roblox roster refresh
The server runs a background refresh at startup if no successful refresh occurred in the previous 24 hours, then repeats every 24 hours. The last successful refresh time is saved in `roster-sync-state.json`. It reads the JAGC group member list (group ID `34475042`) and looks up each member's role in the U.S. Army group (group ID `6051042`). It fills Member=Yes, Roblox username, Discord=N/A for new entries, Current Rank=JAGC group role, Grade=Army group role, Status=Active, and Appointment Date=the date first added. Existing Discord, Branch, Notes, and appointment dates are preserved. Members missing from a successful full JAGC member-list response are marked Former rather than deleted.

Verified admins can also use **Sync roster now** in Personnel Roster. The automatic scheduler runs inside the web service, so it requires the Render service to remain running. For reliable data retention across deploys/restarts, configure a Render persistent disk and set `DATA_FILE` to a path on that disk. Roblox may return HTTP 403 when a group's member-list visibility is restricted; in that case the sync fails safely and does not replace the current roster. See Roblox's announcement about member-list visibility changes: https://devforum.roblox.com/t/updated-upcoming-changes-to-groups-api/4109666


## Background Checks page

The website now includes a **Background Checks** navigation tab. Visitors can check a public Roblox profile by profile URL, username, or numeric user ID. The report displays public account details, group memberships and ranks, up to 25 friends, up to 25 badges, and exact Roblox-ID matches against the JAGC blacklist.

### Administrator blacklist controls
Blacklist add/remove and Discord sync actions require the existing verified JAGC administrator session. The website uses the same top-five JAGC rank verification as the other admin tools.

### Discord blacklist sync setup
Set these hosting environment variables:
- `DISCORD_BOT_TOKEN`: private Discord bot token. Never place this in browser code or commit it to the ZIP.
- `JAGC_DISCORD_ADMIN_IDS`: comma-separated Discord user IDs authorized to author blacklist records in the source channel.
- `JAGC_BLACKLIST_CHANNEL_ID`: optional; defaults to `1425604176762638407`.

Give the bot **View Channel** and **Read Message History** permissions in the source channel. Enable Message Content Intent in the Discord Developer Portal if the channel uses ordinary message text.

Only messages written by IDs listed in `JAGC_DISCORD_ADMIN_IDS` are considered. Each accepted message must contain a structured record:
```
Roblox ID: 123456789
Username: ExampleUser
Reason: Reason for listing
Division: Army Blacklist
```
The sync button imports recognized structured records and replaces the local synced blacklist set. Keep the channel limited to current authoritative records. The system does not independently verify allegations; administrators should review records before posting them.

Roblox friends and badges are capped at 25 entries per check. Any unavailable public Roblox endpoint is labelled unavailable in the report.


### Roblox friends and badges troubleshooting update
The BGC now requests the public friends endpoint without unsupported query parameters, requests up to 100 badges and displays up to 25, and reports the actual Roblox HTTP error when either endpoint fails. An empty successful response is distinguished from an API failure. Roblox privacy settings, moderation restrictions, or temporary API failures can still limit what is returned.


## BGC public-data handling and legal case workflow

The BGC now distinguishes a Roblox HTTP 403 access restriction from an empty friends/badges result. If the friends-list request is restricted, it makes a separate request to Roblox's public friends-count endpoint where available. A count is never presented as a list of names. If Roblox still denies access, the report says the information is restricted/unavailable; it does not claim the account has zero friends or badges. This implementation does not attempt to bypass Roblox access controls.

The Case Registry is intended to support JAGC legal workflow: intake, assignment, evidence/references, review, recommendation, and final disposition. Keep case decisions documented and separate from website administrator access.
