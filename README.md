# Qoot Brand Creator

Tiny Node.js script for creating brands through:

`POST /api/v3/admin/brands`

It accepts CSV exported from Excel or a JSON file.

## Excel / CSV input

Use these column headers:

| arabicName | englishName | doNotIncludeInItemName |
|---|---|---|
| نوكس | Nox | false |
| لوجتك | Logitech | true |

Save the sheet as **CSV UTF-8 (Comma delimited)**.

Run:

```bash
npm start -- "./brands.csv"
```

Accepted boolean values:

- `true` / `false`
- `yes` / `no`
- `1` / `0`

If `doNotIncludeInItemName` is blank or the column is absent, it defaults to `false`.

The script also accepts headers such as `Arabic Name`, `English Name`, and `Do Not Include In Item Name`.

## JSON input

```json
[
  {
    "arabicName": "نوكس",
    "englishName": "Nox",
    "doNotIncludeInItemName": false
  }
]
```

Run:

```bash
npm start -- "./brands.json"
```

## Setup

1. Copy `.env.example` to `.env`.
2. Add the base URL and JWT token.
3. Keep `DRY_RUN=true` for the first run.

```env
QOOT_BASE_URL=https://dev.solstores.com
QOOT_ADMIN_TOKEN=PASTE_ADMIN_JWT_HERE
DRY_RUN=true
DELAY_MS=300
```

## Live creation

Change:

```env
DRY_RUN=false
```

Then run the same command.

Each brand is sent as:

```json
{
  "arabicName": "نوكس",
  "englishName": "Nox",
  "priority": 4,
  "showInHome": null,
  "isEnabled": false,
  "doNotIncludeInItemName": false
}
```
