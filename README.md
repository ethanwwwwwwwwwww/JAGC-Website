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
