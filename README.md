# Budget — iOS-friendly PWA

A small budgeting app that runs in Safari on iPhone and can be installed to the Home Screen. It works offline and stores data locally on the device.

## What it does

- Shows a **global total** of all money invested.
- Lets you **create categories** with a name and color.
- Lets you **add** and **subtract** money in each category, including going below zero.
- Shows an **Alert zone** listing every category that is under and by how much.
- Lets you **move funds** from one category to another without changing the global total.
- Updates the **category balance** and **global total** instantly.
- Keeps a short **recent activity** list, including transfers.

## Using it on an iPhone

1. Upload the `BudgetApp` folder to any static HTTPS host (GitHub Pages, Netlify, Vercel, etc.).
2. On the iPhone, open the hosted URL in **Safari**.
3. Tap **Share** → **Add to Home Screen**.
4. Open the `Budget` icon from the Home Screen. It now behaves like a standalone app and works offline.

> Opening `index.html` directly from the Files app works for basic use, but Home Screen install and offline caching require HTTPS.

## Files

- `index.html` — app shell and sheets
- `styles.css` — layout and iOS safe-area styling
- `app.js` — state, calculations, and interactions
- `sw.js` — offline cache
- `manifest.webmanifest` — install metadata
- `icons/` — Home Screen icons

## Configuration

The locale and currency are set near the top of `app.js`:

```js
const LOCALE = 'fr-CA';       // valid BCP 47 tag, e.g. en-US, fr-CA
const CURRENCY_CODE = 'CAD';  // ISO 4217 code, e.g. USD, CAD, EUR
```

Use a valid locale tag such as `fr-CA` — `fr-CAD` is invalid and will stop the app from loading. Formatting falls back safely if a browser rejects the tag.

## Local data and backups

The live data is saved in `localStorage` under the key `budget-app-v1`, and the app asks the device to keep that storage persistent. iOS web apps cannot silently write files, so the durable copy is a backup file you create yourself:

1. Tap **Save backup file**.
   - On iPhone, the share sheet appears — choose **Save to Files** (or any other location).
   - On desktop, a JSON file is downloaded.
2. To restore, tap **Restore backup** and pick that JSON file. You’ll be asked to confirm before replacing current data.

The Backup card shows when the last file was saved and warns after 7 days. A backup file remains even if Safari browsing data is cleared; localStorage alone does not.
