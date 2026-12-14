# Data

Two kinds of data:

1. **Shared setup:** `data/settings.json`, deployed to Netlify with the app and read by every
   device.
2. **Device data:** stored only on each iPad, in localStorage and IndexedDB. It never leaves the
   device except in a Backup file.

Keys use the prefixes `coloring-app.` (kept from the original coloring app) and `family-app.`.
Backup copies every key with either prefix.

## `data/settings.json`

Written by Setup (`js/setup.js`) on the central computer. Read by `js/settings.js`, which merges
it over defaults (`normalizeSettings`) and caches it in `family-app.settings-cache`.

```json
{
  "version": 1,
  "updatedAt": "2026-10-24T17:30:00.000Z",
  "kids": [{ "name": "Jack" }],
  "coinRules": {
    "sections": {
      "coloring": { "perItem": 2, "dailyLimit": 6, "minActions": 3 },
      "chores":   { "dailyLimit": 20 },
      "math":     { "perItem": 3, "gamePerItem": 1, "dailyLimit": 10 },
      "reading":  { "perItem": 3, "gamePerItem": 1, "dailyLimit": 10 }
    }
  },
  "chores": [
    { "id": "brush-teeth", "name": "Brush teeth", "picture": { "type": "emoji", "value": "🪥" },
      "coins": 2, "kids": [], "days": [] }
  ],
  "store": [
    { "id": "ice-cream", "name": "Ice cream", "picture": { "type": "image", "src": "data/pictures/ice-cream-1729790000.jpg" },
      "price": 30, "limit": "week" }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `kids[].name` | Used only to assign chores. Matched to device profiles by letters only, ignoring case (`nameLetters`). |
| `coinRules.sections.*.dailyLimit` | Most a section can pay per local day. The overall limit is their sum. |
| `perItem` / `gamePerItem` | Coins for a Practice round / a game round (math, reading); for coloring, coins per saved picture. |
| `minActions` | Strokes or fills before a coloring picture earns coins. |
| `chores[].kids` | `[]` means everyone. |
| `chores[].days` | `[]` means every day; otherwise JS weekday numbers (0 = Sunday). |
| `store[].limit` | `null`, `"day"` or `"week"` (weeks start Monday). |
| `picture` | `{ type: "emoji", value }` or `{ type: "image", src }` (a path inside the site). |

Keep `id`s stable. Pending requests, chore history and savings goals refer to them, and store
copies of the name, picture and price so old entries still display after edits.

## localStorage (per device)

| Key | Shape |
| --- | --- |
| `coloring-app.profiles` | `[{ id, name, avatarColor, spellingHelper, autoRead, levels: { math, reading }, savingsGoal: { itemId, name, picture, price } \| null, createdAt }]` |
| `coloring-app.active-profile-id` | id of the signed-in kid, or `null` |
| `family-app.parent-pin-hash` | SHA-256 hex of `family-app-pin:<PIN>` |
| `family-app.settings-cache` | last good copy of `data/settings.json` (normalized) |
| `family-app.coins.<kidId>` | newest first: `[{ id, at, amount, source, label, emoji }]`. `source` is `coloring`, `chores`, `math`, `reading`, `store` or `parent`. Balance = sum. |
| `family-app.chores.<kidId>` | `[{ id, choreId, day: "YYYY-MM-DD", status: "waiting"\|"approved", name, picture, coins, doneAt, decidedAt?, paid? }]`. "Not yet" deletes the entry. Kept about 60 days. |
| `family-app.requests.<kidId>` | `[{ id, itemId, name, picture, price, status: "waiting"\|"paid"\|"declined", at, decidedAt? }]` |
| `family-app.progress.<kidId>` | newest first, max 200: `[{ subject, area, level, correct, total, at }]` |
| `family-app.last-backup` | ISO time of the last backup or restore |
| `family-app.install-hint-dismissed` | `true` once the Add to Home Screen tip is closed |
| `coloring-app.gallery.<kidId>` | old format only. Moved into IndexedDB on first run, then removed. |

## IndexedDB

| Database | Store | Contents |
| --- | --- | --- |
| `family-app` (v1) | `artworks`, keyPath `id`, index `profileId` | `{ id, profileId, dataUrl (PNG), mode: "draw"\|"fill", templateId, createdAt, updatedAt?, coinsPaid? }` |
| `coloring-app-admin` (v1) | `handles` | `assetsRoot`: the project folder handle (computer only), used by the photo editor and Setup |

## Backup file

Made by `Backup.save()` (`js/backup.js`). It opens the Share sheet on an iPad, or downloads
elsewhere.

```json
{
  "format": "learn-and-play-backup",
  "version": 1,
  "createdAt": "...",
  "kids": ["Finn"],
  "localStorage": { "<every coloring-app.* / family-app.* key>": "<raw string value>" },
  "artworks": [ { "...": "IndexedDB artwork records" } ]
}
```

Restore checks `format`, replaces the artworks store, replaces all prefixed localStorage keys,
signs everyone out, and reloads. The PIN comes from the backup.
