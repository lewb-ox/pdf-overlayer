<div align="center">

<img src="public/favicon.svg" alt="" width="88" height="88">

# PlanMark AV

**Plan mark-up for AV.** Colour rooms, place points and symbols, draw cable routes and export a scaled PDF, a schedule and a DXF, all in your browser.

[![Version](https://img.shields.io/github/package-json/v/lewb-ox/planmark-av?label=web%20version&color=276657)](package.json)
[![Desktop release](https://img.shields.io/github/v/release/lewb-ox/planmark-av?label=desktop%20app&color=lightgrey)](https://github.com/lewb-ox/planmark-av/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/lewb-ox/planmark-av/ci.yml?branch=main&label=tests)](https://github.com/lewb-ox/planmark-av/actions/workflows/ci.yml)
[![Web app](https://img.shields.io/github/actions/workflow/status/lewb-ox/planmark-av/pages.yml?branch=main&label=web%20app)](https://github.com/lewb-ox/planmark-av/actions/workflows/pages.yml)
[![Licence: MIT](https://img.shields.io/github/license/lewb-ox/planmark-av?label=licence)](LICENSE)
[![Last commit](https://img.shields.io/github/last-commit/lewb-ox/planmark-av/main)](https://github.com/lewb-ox/planmark-av/commits/main)

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![PDF.js](https://img.shields.io/badge/PDF.js-6-EC1C24?logo=mozilla&logoColor=white)](https://mozilla.github.io/pdf.js/)
[![Runs in the browser](https://img.shields.io/badge/runs%20in-the%20browser-276657?logo=googlechrome&logoColor=white)](#use-it-in-your-browser-no-install)

[**Open the web app**](https://lewb-ox.github.io/planmark-av/) · [**User guide**](docs/user-guide/README.md) · [Developer README](README-DEVELOPERS.md)

</div>

> [!WARNING]
> **The desktop apps are well out of date.** The [Windows and macOS installers](#desktop-apps-and-running-from-source) are version 0.1.2, from 11 November 2026. The web version (0.2.0) has had every update since, including placed points, the symbol library, schedules, page scale and routes, revision clouds, autosave and DXF export, none of which are in the desktop apps. **Use the [web version](#use-it-in-your-browser-no-install)**, which also works offline and can be installed from Chrome or Edge as its own window. To check which version you have, open **?** (help): the version is shown at the bottom.

Mark rooms on a PDF floor plan with transparent colours, add a labelled legend and callout notes, and export a PDF at the original page size and scale. You can draw complex room outlines using straight and curved edges, place power, data and AV points or drawing symbols, draw containment routes, count everything in a schedule, review PDF comments, and send the overlays to an AutoCAD drawing.

The tool runs on your computer in a web browser. Your PDFs are processed in the browser and are not uploaded to a service. There is no account to create.

## Review comments

- **PDF:** Open the **Comments** tab in the Inspector on the right to read annotations and jump to their pages. Select a comment to reply or edit it. To make a new note, choose **Add comment** and click the plan. **Download PDF with comments** downloads a PDF copy with the annotations, without adding the current room overlays. **Export PDF** includes both comments and overlays. **Save project** keeps both sets of edits for later.
- **Text DXF:** Open the file to read, edit, or add file-level comments and download a new DXF copy. These are not drawing markups; AutoCAD ignores them and does not retain them when saving. Binary DXF and DWG review comments are not supported. For a DWG review, export the drawing to PDF first.

## Use it in your browser (no install)

Open **https://lewb-ox.github.io/planmark-av/** in Chrome or Edge. Nothing is installed, and your PDFs stay on your computer: the page is downloaded once, then it opens and edits plans in the browser without sending them anywhere.

After your first visit the tool also works without an internet connection, at the same address. Chrome and Edge can also install it from the browser menu, so it opens in its own window like a desktop app.

New versions appear automatically. If one was published while the tool was open, it is used the next time you open the tool after closing every tab that has it open.

## User guide

The [step-by-step user guide](docs/user-guide/README.md) walks through each job with screenshots, and has sample workflows for a scope document, a contractor brief and a revision.

| Guide | What it covers |
| --- | --- |
| [Colour a plan by AV category](docs/user-guide/av-category-overlay.md) | Categories, tracing rooms, legend, issue details, saving and exporting |
| [Mark power and data points for a contractor](docs/user-guide/contractor-points.md) | Points, quantities, heights, notes and callouts |
| [Produce a schedule and counts](docs/user-guide/schedule.md) | Checking points by room, CSV for Excel, schedule pages in the PDF |
| [Set the page scale and draw cable routes](docs/user-guide/scale-and-routes.md) | Scale, room areas, trunking, tray, conduit and cable routes |
| [Use the symbol library](docs/user-guide/symbol-library.md) | Loading the company symbol pack and placing symbols |
| [Issue a revision](docs/user-guide/issue-revision.md) | Revision numbers, revision clouds and re-issuing |
| [Send your markup to a CAD user (DXF)](docs/user-guide/cad-export.md) | Exporting a DXF and what to tell the CAD user |

The sections below are a quick reference to every feature.

## Marking your first plan

Use the theme control in the header to choose **System**, **Light** or **Dark**. **System** is the default and follows your computer's appearance setting as it changes. Your choice is remembered in this browser when browser storage is available. The PDF page stays white in every theme, and the theme does not change exported PDFs.

1. Select **Open** and choose your plan. You can also drag a PDF into the editor.
2. Choose a category in the **Colour key**. Click a colour swatch to change its colour, the pencil to edit its label, or **+** to add a category. Use **Opacity** to adjust transparency for all rooms in the selected category.
3. Select **Straight edge** and click around a room's corners. Click your first point again, or press **Enter**, to close the shape. You need at least three distinct points enclosing an area.
4. For a curved edge, select **Curved edge**, click the curve's endpoint, then click to place its bend. You can switch between straight and curved tools within one room. To curve the closing edge, click the first point and then place the bend.

   For a rectangular room, select **Rectangle**, click one corner, then click the opposite corner.

   If the plan will be printed or copied in black and white, tick **Black and white patterns** under the colour key. Each category then gets its own hatching (diagonal, cross-hatch, horizontal and so on) on the plan, in the legend and in the exported PDF, so rooms stay distinct without colour. The setting is saved with the project.

   While you draw, or drag a room's corner, points snap to the corners and straight edges of other rooms on the page, so neighbouring rooms share their walls exactly. An orange square shows a corner snap and an orange cross shows an edge snap. Hold **Alt** (**Option** on a Mac) to place a point without snapping. Hold **Shift** to keep a straight edge horizontal, vertical or at 45°.
5. The **Inspector** on the right shows the tool you are using, with a picker for what it places (colour category, point type or route type), and below it the details of whatever you have selected. Its **Comments** tab holds the PDF's review comments.
5. Select **Select**, then click a room to edit it. Drag its white points to adjust corners or its gold handles to adjust curves. Use the **Inspector** on the right to change the room's name or category. The eye buttons hide or show rooms. **Duplicate** (Cmd/Ctrl D) adds a copy of the selected room just beside it. On plans with several pages, **Copy to page…** puts a copy in the same place on another page, which suits floors with a repeated layout.
6. Drag the **legend** to a clear space on the plan. It groups numbered room names under bold category headings and colour swatches, with matching number markers on the plan. Drag a room's number to reposition it. Under **Plan legend → Project details**, set a title, subtitle, notes and footer once for every page. The title defaults to the PDF filename. The same section holds the **issue details**: drawing number, revision, status (for example For pricing), issue date and issued by. These print at the foot of every page's legend; leave a field blank to leave it out. To use different text on one page, open **Edit legend text** on that page. **Use project text on this page** removes that page's own text. Legend position and visibility are also set separately for each page.
7. To mark where something must be installed, choose a type under **Points** in the side panel: **Floor box (FB)**, **Data outlet (D)**, **Power socket (P)**, **AV wall plate (WP)** or **Display position (DISP)**. This selects the **Point** tool. Click the plan to place one; you can keep clicking to place more, and press **Esc** when you're done. Select a point to set its **Quantity**, **Mounting height** (for example 450 mm AFF) and **Notes**. You can also drag it, or press **Delete** to remove it. A point shows its code on the plan, with the quantity when it is more than one (for example FB×2). The legend lists a total for each point type on that page. Points are included in the exported PDF and the editable project. A project with points uses a newer file format, so open it with an up-to-date copy of the tool.

   To use drawing symbols instead of codes, choose **Symbol library** under **Points**. No symbols are built into the tool: choose **Load symbol pack** and pick a `.symbols.json` file your organisation provides (for example the J-STD-710 AV symbols pack, which is licensed to your organisation and must not be shared outside it). The pack is kept in this browser, so you only load it once. Search or browse the categories and choose a symbol to add it as a point type; the Point tool is then ready to place it. Each point type in the **Points** list has a colour swatch, so you can colour symbols by trade or system for easy identification (each pack category starts with its own colour). Select a placed symbol to set its **Rotation**, **Size** and **Symbol text**: the mounting code (top right, for example C for ceiling or W2400 for wall at 2,400 mm), the technology code (middle right), a second technology code and the schedule reference (bottom right). Open **Abbreviations** for the standard codes. Symbols appear in the legend, the schedule, the exported PDF and the CAD export. A project keeps a copy of the symbols it uses, so it opens on another computer without the pack. A project with symbols uses a newer file format, so open it with an up-to-date copy of the tool.

   Choose **Schedule and counts** under **Points** to check every point by room, with a total for each type. A point counts as in a room when it sits inside that room's outline; where rooms overlap, it goes to the smallest one. Points outside every visible room are listed as "Not in a marked room", and rooms with no points are listed too, so nothing is missed. **Download schedule (CSV)** saves the list for Excel or any spreadsheet app, including the room categories for costing. Tick **Add the schedule to the end of the exported PDF** to add it to **Export PDF** as A4 landscape pages. The setting is saved with the project. Routes are listed after the points, with a total length for each route type, and rooms show their area once the page has a scale.
8. To measure areas and lengths, set the **Page scale** in the side panel. Choose **Measure**, click both ends of something whose real length you know (a dimension line or a long wall is best), then type that distance, for example `7.2`, `7200 mm` or `720 cm`, and choose **Set scale**. If the PDF is printed at its true size, you can type the drawing scale instead, for example `100` for 1:100, and choose **Set**. Each page has its own scale. Once it is set, a selected room shows its area, and routes show their length. The scale is saved with the project.
9. To show where containment or cabling runs, choose a type under **Routes**: **Trunking**, **Cable tray**, **Conduit** or **Cable route**. This selects the **Route** tool. Click along the run, then press **Enter**, choose **Finish route**, or click the last point again to finish. Select a route to change its type, add **Notes** (for example 100 × 50 mm, above ceiling) or see its length, and press **Delete** to remove it. The legend lists each route type on the page, with its total length when the page has a scale. Routes are included in the exported PDF, the schedule and the editable project. A project with routes or a scale uses a newer file format, so open it with an up-to-date copy of the tool.
10. To add a note with an arrow, select **Callout**, click the spot the arrow should point to, then click where the note box should go. Type the note and choose **Add callout**. Select a callout to drag its box or arrow tip, double-click the box or choose **Edit callout** to change the text, and press **Delete** to remove it. A note can be up to 500 characters and keeps your line breaks. The box stays on the page and moves aside if it would cover its own arrow. Callouts are included in the exported PDF and the editable project.
11. Use **Undo** and **Redo** in the header, or the shortcuts below, to step back through changes. Dragging a colour or opacity control counts as one change.
12. To show what changed in a new issue, select **Revision cloud** and click two opposite corners of the area. The cloud's tag shows the **Revision** from the project details, if you have set one. Select a cloud to change its **Revision tag** in the Inspector on the right, or press **Delete** to remove it. Revision clouds are included in the exported PDF, the CAD export and the editable project. A project with clouds uses a newer file format, so open it with an up-to-date copy of the tool.
13. Use the page selector for plans with several pages. **Zoom**, **Pan** and **Fit page** help you trace accurately. Hold **Ctrl** (or **Cmd** on a Mac) and scroll, or pinch on a trackpad, to zoom around the pointer. Finish or cancel the current room before changing pages.

On smaller screens, use the menu button above the plan to open the colours and rooms panel. The **?** button opens drawing help.

## Saving your work and exporting a PDF

There are two ways to save, depending on what you need:

| Action | What you receive | When to use it |
| --- | --- | --- |
| **Save project** — beside Open | A `.planmark.json` file containing your original PDF, room shapes, colours and legend settings | To continue editing later. Reopen it using **Open file**. Projects saved as `.overlayer.json` by earlier versions still open. |
| **Export PDF** | A PDF containing your original plan, visible room colours, legends, callouts and any comment changes | To share, view or print the finished plan. Keep an editable project too if you may need to revise it. |
| **Export for CAD (DXF)** — in the menu beside Export PDF | A DXF of one page's overlays, on layers | To give a CAD user the overlays as linework. See [Exporting the overlays to CAD](#exporting-the-overlays-to-cad). |

Files are downloaded through your browser, normally to your Downloads folder unless you choose another location. Saving does not overwrite the original plan. Hidden rooms are excluded from the exported PDF and its legends.

Finish or cancel any unfinished shape before saving or exporting. Save an editable project regularly. The browser's autosaved copy only keeps the most recent plan you changed, and clearing browser data removes it.

### PDF layers

The exported PDF puts the overlays on layers: **Rooms**, **Routes**, **Points**, **Revision clouds**, **Legend** and **Callouts**. In Acrobat, Bluebeam, Foxit and most browser PDF viewers, open the layers panel to turn them on and off, for example to see the original plan without the room colours. All layers are on when the PDF opens, and viewers without a layers panel simply show everything.

### Text in other scripts

Legend text, room names, category labels and callouts can use any script your computer has fonts for, such as Chinese, Greek, Cyrillic or Arabic. In the exported PDF, a line that uses only Latin letters, numbers and punctuation is written as PDF text. A line with other characters is added as a high-resolution image of that line, drawn with the same fonts you see on screen. It prints correctly but cannot be selected or searched in the PDF.

### Keeping the plan's scale when printing

PDF export preserves the original page dimensions and existing plan content, including rotated or cropped pages. It adds the overlays without turning the plan into an image.

When printing, choose **Actual size** or **100%**. **Fit to page** can change the physical scale. The tool preserves the scale already present in the PDF; it does not check or calibrate the drawing's measurements.

## Exporting the overlays to CAD

Open the menu beside **Export PDF** and choose **Export for CAD (DXF)** to download one page's overlays as a DXF that AutoCAD and other CAD apps open directly. Rooms, routes, points, callouts and revision clouds each go on their own layer, named `PDFO-…` (for example `PDFO-ROOM-AV1` or `PDFO-ROUTE-CABLE_TRAY`), in the nearest AutoCAD colour. Rooms are outlines without fills, and routes keep their dash pattern.

Choose the units:

- **Real-world mm (model space)** uses the page scale (see step 8 above), so the DXF lines up with a drawing in millimetres when its origin is at the plan's lower-left corner. Otherwise, move it into place. This option needs a page scale.
- **Sheet mm** or **Sheet inches (paper space)** put the overlays on the printed sheet, to attach in a layout plotted 1:1. Enter the sheet origin as below.

Attach or insert the DXF at 0,0.

### Adding the rooms to a DWG (experimental)

If your PDF was plotted from an AutoCAD layout, you can add the same rooms to a copy of the original drawing as native hatches and outlines. This needs the separate DWG save tool described in the [developer README](README-DEVELOPERS.md#dwg-save-tool), which requires Python and ODA File Converter. It is experimental: check the result in AutoCAD before you rely on it.

1. Open the menu beside **Export PDF** and choose **Export for CAD (DXF)**, then open **Advanced: data for the DWG save tool**.
2. Enter the AutoCAD layout name for each page that has rooms. Page 1 defaults to `Layout1`.
3. Choose the layout's paper units, normally millimetres, and the paper-space coordinate of the sheet's lower-left corner, normally 0, 0.
4. Select **Download overlay data** and pass the `-dwg-overlays.json` file to the DWG save tool.

This only lines up when the PDF was plotted from the layout at 1:1 with the whole sheet on the page, for example with the **Layout** plot area. It does not work for PDFs plotted from model space, scaled to fit, or cropped. Hidden rooms, legends, room numbers, points, callouts and comments are not included.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| `node` or `npm` is not recognised, or you see `command not found` | Install Node.js LTS, then close and reopen your terminal. Run `node --version` and `npm --version` again. |
| A warning mentions `EBADENGINE` or an unsupported Node.js version | Install Node.js 24 or a newer LTS release, reopen the terminal and run `npm ci` again. |
| An error mentions `ENOENT` or a missing `package.json` | Your terminal is in the wrong folder. Open it in the extracted folder that contains `package.json`, then retry. |
| Windows PowerShell says `npm.ps1` cannot run because scripts are disabled | Use **Command Prompt** as described above. Alternatively, use `npm.cmd ci` and `npm.cmd start` in PowerShell. |
| Installation fails with a network, certificate or proxy error | Check your internet connection. On a managed computer or network, ask your IT support team whether npm downloads are permitted. Retry `npm ci` once the connection is working. |
| The browser cannot connect to the Local address | Check that `npm start` is still running, then copy the exact Local address from the terminal. If the terminal was closed, start the tool again. |
| The address uses a port other than `5173` | Another application may be using that port. Open the address actually printed in the terminal. |
| Save or Export is disabled | Finish the shape using **Enter** or **Close shape**, or press **Esc** to cancel it. Wait for any opening or exporting operation to finish. |
| Some characters show as empty boxes | Your computer has no font for that script. Install a font for it, such as one from the Noto family, then reload the tool. |
| A PDF will not open | Password-protected PDFs are not supported. Save an unprotected copy first. PDF files must be no larger than 100 MB; saved projects must be no larger than 160 MB. |
| A room or category is missing from the exported plan or legend | Check the room's eye button. The legend only includes categories used by visible rooms on that page. Also check that the page's **Plan legend** switch is on. |
| Export says the legend is too tall | Shorten the legend text and room names, reduce the number of room entries on that page, or switch off that page's legend before exporting. |

## Keyboard shortcuts

Use **Cmd** on macOS or **Ctrl** on Windows/Linux where shown.

| Action | Shortcut |
| --- | --- |
| Select | V |
| Straight edge | S |
| Curved edge | C |
| Rectangle | B |
| Place a point without snapping | Hold Alt / Option |
| Keep an edge straight or at 45° | Hold Shift |
| Duplicate selected room | Cmd/Ctrl D |
| Point | P |
| Route | R |
| Revision cloud | K |
| Finish route | Enter, or click the last point again |
| Callout | T |
| Pan | H |
| Set the page scale (measure) | M |
| Help | ? |
| Close shape | Enter |
| Cancel shape, route or measurement / clear selection | Esc |
| Remove latest point or pending curve endpoint | Backspace |
| Delete selected room, callout, point, route or revision cloud | Delete / Backspace |
| Zoom around the pointer | Cmd/Ctrl + scroll, or pinch |
| Undo | Cmd/Ctrl Z |
| Redo | Cmd/Ctrl Shift Z |
| Save project | Cmd/Ctrl S |

## Desktop apps and running from source

> [!CAUTION]
> The desktop apps are version 0.1.2 and are missing most current features. See the [notice at the top](#planmark-av) and use the [web version](#use-it-in-your-browser-no-install) instead where you can.

### Windows app (no Terminal required)

Run the PlanMark AV Setup executable supplied with the release and follow the installer prompts. Launch **PlanMark AV** from the Start menu. The unsigned installer may trigger a Windows security warning; only run a copy obtained from a source you trust. PDFs are processed locally and are not uploaded.

### macOS app (no Terminal required)

Download the PlanMark AV `.dmg` supplied with the release, open it, and drag **PlanMark AV** to **Applications**. The app is unsigned because it is distributed without an Apple Developer account, so macOS may block the first launch. In Finder, Control-click the app in Applications, choose **Open**, then choose **Open** again in the prompt. If that option is unavailable, open **System Settings → Privacy & Security**, scroll to the security message for PlanMark AV, and choose **Open Anyway**. You only need to approve the first launch. Only do this for an app obtained from a source you trust.

The app runs locally. PDFs are processed on your Mac and are not uploaded. An Apple Developer account would be needed for Developer ID signing and notarization, which removes this first-launch warning.

### Run it from the source code

This runs the latest version on your own computer, without the hosted web page. You will need:

- A Windows, macOS or Linux computer.
- An up-to-date desktop web browser, such as Chrome or Edge.
- **Node.js and npm**, installed using the instructions below. These run the tool on your computer.

### First-time setup

#### 1. Install Node.js

Go to the [official Node.js download page](https://nodejs.org/en/download) and install a release marked **LTS** for your operating system. Use Node.js 24 or a newer LTS release. If you already have Node.js 22, it must be version 22.13.0 or later.

The Node.js installer also installs **npm**. Follow the installer prompts, then close and reopen any terminal windows you already had open.

To check the installation, open **Terminal** on macOS or Linux, or **Command Prompt** on Windows, and run these commands one at a time:

```sh
node --version
npm --version
```

Each command should print a version number. For example, `v24.x.x` for Node.js; the actual numbers will vary. If either command is not recognised, see [Troubleshooting](#troubleshooting).

#### 2. Download PlanMark AV

1. Open the [PlanMark AV project on GitHub](https://github.com/lewb-ox/planmark-av). Sign in if GitHub asks you to.
2. Select **Code**, then **Download ZIP**.
3. Extract the ZIP into a folder you can keep, such as your Documents folder. On Windows, use **Extract All**; on macOS, double-click the ZIP.
4. Open the extracted folder. It will normally be called `planmark-av-main`. You should see files including `README.md`, `package.json` and `package-lock.json`.

If someone has already given you an extracted copy of the project, use that folder and skip the download.

#### 3. Open a terminal in the project folder

The terminal needs to be in the folder containing `package.json`.

- **Windows:** open that folder in File Explorer, click the address bar, type `cmd`, then press Enter. A Command Prompt opens in that folder.
- **macOS:** open Terminal, type `cd` followed by a space, drag the extracted project folder from Finder into the Terminal window, then press Enter.
- **Linux:** open a terminal in the extracted folder using your file manager, or use `cd` to move into it.
- **If using VS Code:** open the project folder, then select **Terminal → New Terminal**.

#### 4. Install the tool's components

In that terminal, run:

```sh
npm ci
```

Wait until the command finishes and the terminal prompt returns. This downloads the versions recorded in the project's lock file, as described in the [npm installation documentation](https://docs.npmjs.com/cli/v11/commands/npm-ci/). You normally only need to do this during setup or after downloading an updated version of the tool.

#### 5. Start the tool

Run:

```sh
npm start
```

The terminal should show a **Local** address, usually:

```text
http://127.0.0.1:5173/
```

Open the address shown in your browser. Use the address from your terminal if its port number is different. Keep the terminal open while you use the tool.

You should now see an example floor plan with several coloured rooms. You can try the tools on this example before opening your own PDF. Opening `index.html` directly will not start the tool.

### Starting and stopping next time

To use the tool again:

1. Open a terminal in the same project folder, as described in step 3 above.
2. Run `npm start`.
3. Open the **Local** address in your browser.
4. If you saved an editable project previously, use **Open** to load it.

To stop, save your project, return to the terminal and press **Ctrl+C**. On Windows, confirm if asked to terminate the batch job. You can then close the terminal and browser tab.

**Save an editable project before closing or stopping the tool.** Your latest changes are also kept in this browser as you work. If the browser closes or refreshes, the next time you start the tool it offers to **Restore** that work. This copy stays on this computer and in this browser only, so it is not a replacement for a saved project.

### Updating your copy

Save any open work as an editable project first. Download and extract a fresh copy of the project into a new folder, then repeat setup steps 3–5 in that folder. Open your saved `.planmark.json` file to continue working. Keep your saved projects somewhere you can find them independently of the application folder.

Development and hosting information is in the [developer README](README-DEVELOPERS.md).

## Licence

PlanMark AV's source code is released under the [MIT licence](LICENSE).

The licence covers this repository only. Symbol packs (`.symbols.json` files), such as the AVIXA J-STD-710 AV symbols, are not part of this project and are not covered by it: they are licensed separately by their publisher, and their own terms decide who may use and share them.
