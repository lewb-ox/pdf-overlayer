# PDF Overlayer user guide

PDF Overlayer lets you mark up an architect's PDF floor plan without CAD software. You colour rooms, place outlets and other points, draw cable routes, and export a PDF at the plan's original size and scale.

Your PDFs never leave your computer. The tool works in Chrome or Edge, and there's nothing to sign in to.

## What goes on which plan

We use the tool for two different jobs, and the plans go to different people:

| Plan | What's on it | Who it's for |
| --- | --- | --- |
| **AV category plan** | Rooms coloured by AV category, with a legend | Us: scope documents, records and costing. Contractors don't need to understand the categories. |
| **Services plan** | Points (floor boxes, data, power, wall plates, displays, symbols), mounting heights, quantities, cable routes, notes and the schedule | External M&E contractors, so they know what power and data to provide and where |

## Sample workflows

**Scope document for a new site (internal)**

1. [Colour a plan by AV category](av-category-overlay.md) for each floor.
2. [Set the page scale](scale-and-routes.md#part-1-set-the-page-scale) so rooms show their areas.
3. [Download the schedule as a spreadsheet](schedule.md#download-it-for-excel) for room areas and categories for costing.
4. Export the PDF and file it with the scope document.

**Power and data brief for an M&E contractor**

1. Open the saved category project, or trace the rooms on a new plan.
2. [Mark power and data points](contractor-points.md), with quantities, heights and notes. Use [the symbol library](symbol-library.md) if the job needs proper symbols.
3. [Draw the cable routes](scale-and-routes.md#part-2-draw-cable-routes) the contractor needs to provide.
4. [Check the schedule](schedule.md) and tick **Add the schedule to the end of the exported PDF**.
5. Set the status to "For pricing" and export the PDF. If the contractor asks for CAD, [send a DXF](cad-export.md) too.

**Changes after issue**

1. Open the saved project and make the changes.
2. [Issue a revision](issue-revision.md): new revision number, clouds round the changes, export.

## Step-by-step guides

| Guide | What it covers |
| --- | --- |
| [Colour a plan by AV category](av-category-overlay.md) | Categories, tracing rooms, legend, issue details, saving and exporting |
| [Mark power and data points for a contractor](contractor-points.md) | Points, quantities, heights, notes and callouts |
| [Produce a schedule and counts](schedule.md) | Checking points by room, CSV for Excel, schedule pages in the PDF |
| [Set the page scale and draw cable routes](scale-and-routes.md) | Scale, room areas, trunking, tray, conduit and cable routes |
| [Use the symbol library](symbol-library.md) | Loading the company symbol pack and placing symbols |
| [Issue a revision](issue-revision.md) | Revision numbers, revision clouds and re-issuing |
| [Send your markup to a CAD user (DXF)](cad-export.md) | Exporting a DXF and what to tell the CAD user |

The [main README](../../README.md#keyboard-shortcuts) lists every keyboard shortcut, and the **?** button in the tool gives a short summary.

## The basics

- **Open file** opens a PDF, or a project you saved earlier.
- **Save editable project** (disk icon, **Ctrl S**) saves everything so you can carry on later. Do this often.
- **Export PDF** makes the finished PDF to share or print. Print it at **Actual size** or **100%** to keep the scale.
- **Undo** and **Redo** are above the plan, or press **Ctrl Z** and **Ctrl Shift Z** (**Cmd** on a Mac).
