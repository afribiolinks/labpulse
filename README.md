<p align="center">
  <img src="docs/assets/afribiolink-logo.png" alt="Afribiolink Scientific" width="240">
</p>

# LabPulse

**Free lab inventory and QR labels that work offline. Your data stays in your lab.**

LabPulse turns any phone into a lab inventory scanner for life-science labs. Print QR labels, scan to use, move or restock, and get warned before reagents expire or run out. It is built by [Afribiolink Scientific](https://afribiolinks.com) for labs where imported reagents take weeks to arrive and power and internet come and go.

- **Website and app:** published from the `docs/` folder with GitHub Pages
- **Contact:** [contact@afribiolinks.com](mailto:contact@afribiolinks.com)
- **License:** MIT

## Features

- Scan-first: scan a label, then Use, Restock or Move in two taps
- QR, Data Matrix and Code 128 labels on standard A4 sticker sheets, generated on the device
- Reads GS1 manufacturer barcodes (product code, lot, expiry)
- Rooms, freezers, racks and boxes with slot grids
- Alerts for expired, expiring, low-stock, service-due and out-of-range items
- Run-out forecasts using supplier lead times, and use-oldest-first prompts
- Orders (request, approve, order, receive), aliquots, equipment booking
- Stock-take, temperature logs, bulk actions, spreadsheet import
- Activity log, reports, password-protected backups
- Optional end-to-end encrypted sync between phones
- Installable on phones and fully offline

## What is in this repository

| Path | What it is |
| --- | --- |
| `docs/index.html` | Introduction page |
| `docs/guide.html` | User guide |
| `docs/app/` | The LabPulse app: `index.html`, offline service worker, install manifest and icons |
| `docs/assets/` | Afribiolink Scientific logo |
| `server.js` | Optional server: serves `docs/` and relays encrypted sync data. No dependencies, Node.js 18+ |
| `package.json` | Start script for hosting services (`npm start`) |
| `LICENSE` | MIT License |

## Publish the website with GitHub Pages

1. Push this repository to GitHub as `labpulse`.
2. On GitHub, open the repository's **Settings › Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, branch **main**, folder **/docs**, and save.
4. After a minute or two, the site is live at `https://<your-github-name>.github.io/labpulse/`:
   - Introduction page: `/labpulse/`
   - User guide: `/labpulse/guide.html`
   - App: `/labpulse/app/`

GitHub Pages serves over https, so the camera, installing on phones and offline use all work. GitHub Pages is static, so it cannot run the sync server; phones there work on their own and share data with backups. For sync, see below.

## Run it on your computer

```
node server.js
```

Then open http://localhost:8080 (introduction page) or http://localhost:8080/app/ (the app). The camera, installing and sync all work on `localhost`.

## Sync between phones (optional)

Sync needs `server.js` running on a host with Node.js 18 or newer and a persistent disk, such as Render, Railway, Fly.io or any Linux server.

1. Deploy this repository and set the start command to `node server.js` (or `npm start`).
2. Give the server a persistent folder and set `DATA_DIR` to it (for example `/data`). Without it, sync data is lost on restart.
3. Serve it over https (hosting services do this; on your own server use a proxy such as Caddy or nginx).
4. Open `https://your-server/app/` on the first phone, then More › Sync between phones › Turn on sync.
5. On each other phone, open the same address, tap **Join it with a sync code**, and scan the code shown under More › Sync between phones › Add a phone.

If the app stays on GitHub Pages and the server runs elsewhere, set `ALLOW_ORIGIN` on the server to the Pages address (for example `https://<your-github-name>.github.io`) and enter the server's address when turning on sync.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8080` | Port to listen on |
| `DATA_DIR` | `./data` | Folder for encrypted room files; must persist |
| `PUBLIC_DIR` | `./docs` | Folder with the website and app |
| `ALLOW_ORIGIN` | `*` | Website allowed to call the sync API |
| `MAX_MB` | `8` | Largest encrypted lab snapshot accepted, in MB |

### What the server can see

Each phone derives a room ID, an access token and an AES-GCM-256 encryption key from the lab's 24-character sync code (HKDF-SHA-256), and encrypts a snapshot of the lab before sending it. The server stores only those encrypted snapshots and a hash of the token; it never receives the code or the key. Anyone with the code and the server address can read and change the lab, so share it only with lab members.

## Privacy

- Lab records are stored on the phone (browser storage). Nothing is uploaded unless sync is turned on, and then only in encrypted form.
- Labels carry only a short ID such as `LP1-7KQ2-M9X3TD`.
- The app makes no analytics or tracking requests. It loads fonts from Google Fonts and, for reading QR codes from photos on iPhone, a decoder from jsDelivr; both are cached for offline use.

## Updating

Replace the files in `docs/app/` and change the `CACHE` name at the top of `docs/app/sw.js` (for example `labpulse-0.4.1`) so installed phones pick up the new version.

## Known limits

- One lab per browser profile.
- PINs record who did what; they are not strong security.
- The sync server has no built-in rate limiting; put it behind a proxy for public deployments.

## Contact

Afribiolink Scientific · [afribiolinks.com](https://afribiolinks.com) · [contact@afribiolinks.com](mailto:contact@afribiolinks.com)

## License

Released under the [MIT License](LICENSE). Copyright © 2026 Afribiolink Academy.
