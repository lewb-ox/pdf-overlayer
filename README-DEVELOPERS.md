# PlanMark AV — Developer guide

For installation and everyday use, see the [user README](README.md).

## Technology

The application uses React, TypeScript, Vite, PDF.js and pdf-lib.

## Running locally

Run `npm ci` to install the locked dependencies, then `npm start` to launch the local Vite development server. Open the Local address shown in the terminal.

## Version number

The version in `package.json` is the app's version. `vite.config.ts` injects it as `__APP_VERSION__` (declared in `src/globals.d.ts`), and the help dialog shows it, so users can say which version they are running. The README badge reads the same field. Bump it with `npm version <x.y.z> --no-git-tag-version` when a batch of changes ships.

The desktop builds (`desktop/main.cjs`, `npm run desktop:dist` and `npm run desktop:dist:win`) were last released as 0.1.2 and have not been rebuilt since. Rebuild and publish a new release, or retire them, before pointing anyone at the installers again.

## Checks

`src/legend.ts` builds the shared layout used by `LegendGraphic.tsx` and PDF export. Export writes text with the embedded DM Sans Latin subset. Any line with a character outside it (legend, room numbers or callouts) is rasterised by `rasterText` in `src/pdfExport.ts` using the browser's fallback fonts, so it matches the on-screen preview. Keep all text wrapping, category grouping and room numbering in that shared model. Room numbers and optional marker positions are saved with overlays; legend text is stored per page. Older version-1 projects without these optional fields receive automatic numbers when opened.

Theme logic is in `src/theme.ts`, with a small pre-load initialiser in `index.html` to prevent a light flash. Keep their storage key and theme resolution consistent. The interface palette is defined by the light and dark semantic tokens in `src/styles.css`; document colours and the white PDF page are independent of the interface theme. Theme preference is a browser setting, separate from saved PDF projects.

Run these commands from the project folder after installing the dependencies:

```sh
npm test
npm run build
npm run test:e2e
```

The browser tests require an installed Google Chrome. Their configuration is in `playwright.config.ts`. Export checks cover page rotations, crop boxes, non-default PDF units, preserved source text and overlay alignment.

## Building and hosting

`npm run build` creates `dist/` for hosting on an HTTP(S) static server. No backend or secrets are required; PDF workers and fonts are bundled locally.

The build is split so the editor appears before the PDF libraries arrive. The first script holds the app shell and React. `src/pdf.ts` (opening, the example plan and PDF comments) loads PDF.js and pdf-lib on start, each in its own chunk (see `manualChunks` in `vite.config.ts`). PDF export with fontkit (`src/pdfExport.ts`), DXF comments and the DWG export dialog load the first time they are used. Keep static imports of these modules out of `App.tsx` and the shared modules it imports, or they will rejoin the first script; `import type` is fine. Shared helpers that do not need a PDF library belong in `src/files.ts` or `src/model.ts`.

Assets use relative paths (`base: './'`), so the same build works from file:// in the desktop app and from any subpath. `VITE_BASE` overrides it at build time.

The hosted copy at https://lewb-ox.github.io/planmark-av/ is published by `.github/workflows/pages.yml` on every push to `main`. It needs a one-time repository setting: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

For offline use, `vite-plugins/offline.ts` emits `sw.js`, a service worker that stores every file of the build in a cache named after a hash of the file list. `src/main.tsx` registers it for production builds served over HTTP(S). A new deploy installs alongside the old one and takes over once no tab still runs the old version, so lazily loaded chunks never go missing mid-session. `tests/e2e/offline.spec.ts` checks it against a production build served on port 4173.

**Former name.** The app was called PDF Overlayer. Internal identifiers keep that name on purpose so existing work keeps loading: the project file `format: "pdf-overlayer"` and symbol pack `format: "pdf-overlayer-symbols"` markers, the IndexedDB databases (`pdf-overlayer` autosave, `pdf-overlayer-symbols`), the `pdf-overlayer.theme` localStorage key, the `pdf-overlayer-` service worker cache prefix, the `PdfOverlayer` PDF layer keys, the `PDF_OVERLAYER` DWG xdata app id, and the Electron `appId` (so desktop installs upgrade in place). New projects save as `.planmark.json`; the app still opens `.overlayer.json` and any other `.json` project. The GitHub repository was renamed from `lewb-ox/pdf-overlayer` to `lewb-ox/planmark-av`; GitHub redirects the old repository address, but not the old GitHub Pages address.

The **Step-by-step user guide** link in the help dialog opens `docs/user-guide/README.md` on GitHub. To point it at another copy, for example on a private host, set `VITE_USER_GUIDE_URL` when building: `VITE_USER_GUIDE_URL=https://example.internal/pdf-overlayer/guide/ npm run build`. The guide's screenshots are in `docs/user-guide/images/`; retake them if the screens they show change.

**Default symbol pack.** On a private deployment, set `DEFAULT_SYMBOL_PACK_URL` in `src/config.ts` (or `VITE_DEFAULT_SYMBOL_PACK_URL` at build time) to where the organisation's `.symbols.json` is served, for example `./symbols/j-std-710.symbols.json`. The **Build for private cloud** workflow below sets it for you. The Symbol library then loads it automatically and picks up updates. Leave it empty on public hosting: the licensed pack must never be published.

### Building for the company web server

`.github/workflows/cloud-build.yml` builds a copy for a private Apache (LAMP) host and offers it as a download. It deploys nothing and changes nothing in the repository.

1. On GitHub, open **Actions → Build for private cloud → Run workflow**.
2. Fill in the boxes, or keep the defaults:
   - **Symbol pack**: where the app finds the licensed pack. The default, `./symbols/j-std-710.symbols.json`, means a `symbols` folder beside `index.html`. Leave it empty for no default pack.
   - **Base path**: keep `./`, which works from any folder. Only set a fixed path such as `/planmark/` if the server needs it.
   - **User guide link**: optional; leave empty to keep the GitHub copy.
3. When the run finishes, download **planmark-av-web** from the run's page (it is kept for 7 days) and unzip it.
4. Copy everything inside to the folder on the server. For the default symbol pack setting, create `symbols/` there and put `j-std-710.symbols.json` in it.
5. Open the app, choose **Symbol library** under **Points** and check that the pack has loaded.

The app needs no server settings. Every script in the build, the PDF.js worker included, ends in `.js` (PDF.js ships its worker as `.mjs`, which many servers send with a type browsers refuse to run; `vite.config.ts` renames it). Serve the app over HTTPS so the offline worker can run.

`htaccess.example` (from `deploy/apache/`) holds optional Apache settings: file types older servers may not know (`.wasm`, `.json`, `.webmanifest`), compression, and headers that make browsers check `index.html`, `sw.js` and the symbol pack for updates while caching the hashed files in `assets/`. To use them, rename it to `.htaccess`. If the page then shows a 500 error, the server's `AllowOverride` forbids one of the settings (common in `~user` folders): delete the file, or remove blocks until the error stops.

This repository is public, so other GitHub users can see a run's inputs and download its build while it is kept. Use relative paths like the defaults rather than private server addresses, and never commit or upload the symbol pack itself. The same settings work locally: `VITE_BASE=./ VITE_DEFAULT_SYMBOL_PACK_URL=./symbols/j-std-710.symbols.json npx vite build`, then optionally copy `deploy/apache/htaccess.example` into `dist/` as `.htaccess`.

`npm run preview` serves a local preview of an existing build; it is not a production hosting service.

## macOS desktop packaging

Install dependencies with `npm ci`, then run `npm run desktop:dist` on macOS. electron-builder writes an unsigned `.dmg` and `.zip` to `release/`. The build does not require an Apple Developer account. Build separate artifacts on Apple Silicon and Intel Macs, or configure a universal build after checking all native dependencies. Distribute the DMG and publish a checksum through a trusted release channel. Users must approve the unsigned app once through Finder's Control-click → Open flow or Privacy & Security settings. Signing/notarization requires an Apple Developer account and is not configured here.

The Electron window disables Node integration, enables context isolation and sandboxing, and loads the built local Vite app. Do not add arbitrary remote navigation or enable Node integration for web content.

PDF rendering uses the `pdfjs-dist/legacy/build` entry points for both the API and worker. These include PDF.js's compatibility support for APIs such as `Map.getOrInsertComputed` and `WeakMap.getOrInsertComputed`, which may be absent in Electron's bundled Chromium. Keep the API and worker on the same build and version. `tests/e2e/pdf-compatibility.spec.ts` checks rendering with these APIs initially unavailable.

## Windows desktop packaging

On Windows, run `npm ci` and then `npm run desktop:dist:win`. The unsigned NSIS installer is written to `release/`. It supports a choice of installation directory and does not require Node.js on the target computer. Windows may warn when opening the unsigned installer; signing is not configured.

## DWG save tool

`tools/save_dwg.py` is experimental. It writes a copy of a DWG or DXF with editable paper-space overlays. It runs separately from the editor. Its input is the file from the editor's **Export overlays for DWG** button (`src/dwgExport.ts`), which converts room outlines from PDF points to layout paper units using the paper units and sheet origin entered in that dialog. That conversion assumes the PDF is a 1:1 plot of the whole layout sheet. Install [ODA File Converter](https://www.opendesign.com/guestfiles/oda_file_converter) and use Python with `ezdxf==1.4.5`. The round trip was tested on Windows with ODA File Converter 27.10.

```powershell
python -m pip install ezdxf==1.4.5
python tools/save_dwg.py --converter "C:\Program Files\ODA\ODAFileConverter\ODAFileConverter.exe" "original.dwg" "overlays.json" "marked up.dwg"
```

You can also write the file by hand. Each overlay specifies an existing paper-space layout, a hex color, fill opacity between zero and one, and vertices in that layout's CAD coordinates. The path closes automatically. Other keys, such as the `name` written by the editor, are ignored. A `control` point on a vertex bends the edge arriving at that vertex, including the closing edge when set on the first vertex.

```json
[
  {
    "layout": "Layout1",
    "color": "#3a997e",
    "opacity": 0.4,
    "vertices": [
      {"x": 200, "y": 200},
      {"x": 250, "y": 200},
      {"x": 250, "y": 240, "control": {"x": 255, "y": 220}},
      {"x": 200, "y": 240}
    ]
  }
]
```

The output is an AutoCAD 2018 DWG with native solid hatches and closed polylines on a separate layer. Curves are approximated by polyline segments. Before saving the copy, the tool reopens it through ODA and verifies the layout settings, existing entity records, drawing object counts, and the new overlay geometry and appearance. The intermediate DXF keeps the original records from ODA's conversion. Proprietary DWG data outside that conversion is not covered by the checks. Keep the source drawing and save the copy alongside it when the drawing uses relative external reference paths.
