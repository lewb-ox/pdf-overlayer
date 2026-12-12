# Guide: Colour a plan by AV category

This guide takes you from an architect's PDF to a finished plan with every room coloured by its AV category, a legend, and a PDF you can file with the scope document.

**Time:** about 15 minutes for a typical floor once you know the steps.
**You need:** the floor plan as a PDF, and your list of AV categories (for example AV1 to AV4).

> **Who is this plan for?** The coloured category plan is for us: scope documents, internal records and costing. Contractors don't need to understand the category labels, so don't send it to an M&E contractor as their brief. What they need (points, schedules and routes) is covered in [Mark power and data points for a contractor](contractor-points.md).

## The steps at a glance

1. [Open the plan](#1-open-the-plan)
2. [Set up the categories](#2-set-up-the-categories)
3. [Trace and colour each room](#3-trace-and-colour-each-room)
4. [Check names and categories](#4-check-names-and-categories)
5. [Fill in the legend and issue details](#5-fill-in-the-legend-and-issue-details)
6. [Save the project and export the PDF](#6-save-the-project-and-export-the-pdf)

---

## 1. Open the plan

1. Open PlanMark AV in Chrome or Edge. The first time, you'll see an example plan you can practise on.
2. Select **Open** at the top right and choose the PDF. You can also drag the PDF onto the window.
3. If the PDF has several floors, use the **Page** selector above the plan to move between them.

![The plan open in the editor, ready to trace](images/av-category-overlay/02-plan-open.png)

**Tips**

- Get the cleanest PDF you can from the architect. A vector PDF (one where you can zoom right in without the lines going blurry) is much easier to trace than a scan.
- Password-protected PDFs won't open. Ask for an unprotected copy.
- If you see a **Restore** offer when you open the tool, that's your last unsaved work from this browser. Choose it if you want to carry on where you left off.

## 2. Set up the categories

The **Colour key** at the top of the left-hand panel holds the categories. It starts with **AV1**, **AV2**, **AV3** and **AV4**.

![The Colour key, with a category label being edited](images/av-category-overlay/03-colour-key.png)

- **Rename a category:** select the pencil beside it, type the new name, and press **Enter**.
- **Change its colour:** click the coloured square and pick a colour.
- **Add a category:** select **+** beside **Colour key**.
- **Remove a category:** select it, open **Manage selected category**, and choose **Remove**. You can only remove a category that no room uses.
- **Make the colour lighter or stronger:** select the category and drag the **Opacity** slider. Around 30% keeps the plan underneath easy to read.

Do this before you start tracing, so every job uses the same names and colours. The number beside each category shows how many rooms use it.

## 3. Trace and colour each room

Every room is drawn in the category that is selected in the **Colour key**, so **pick the category first, then draw the room.** If you get it wrong, you can change it afterwards (step 4).

### Square or rectangular rooms: use Rectangle

1. Select the category in the Colour key.
2. Select **Rectangle** in the toolbar above the plan (or press **B**).
3. Click one corner of the room, then click the opposite corner.

![Drawing a rectangle. It snaps to the wall of the room next door](images/av-category-overlay/05-rectangle-snap.png)

### Any other shape: use Straight edge

1. Select the category in the Colour key.
2. Select **Straight edge** (or press **S**).
3. Click each corner of the room in turn, going round the room.
4. To finish, click the first corner again, or press **Enter**.

![Tracing a room corner by corner. The dashed line shows the edge you are about to place](images/av-category-overlay/04-tracing-straight.png)

### Rooms with a curved wall: use Curved edge

Trace the straight walls as above. When you reach the curve, select **Curved edge** (or press **C**), click where the curve ends, then click to set how far it bows out. Switch back to **Straight edge** for the rest of the room.

### Tracing tips

- **Snapping:** corners snap to the corners and walls of rooms you've already drawn, so rooms next to each other share a wall exactly. An orange square means you've snapped to a corner, an orange cross means you've snapped to an edge. Hold **Alt** (**Option** on a Mac) if you don't want it to snap.
- **Straight lines:** hold **Shift** to keep an edge perfectly horizontal, vertical or at 45°.
- **Mistakes while drawing:** press **Backspace** to remove the last corner, or **Esc** to cancel the room.
- **Mistakes after drawing:** use **Undo** (**Ctrl Z**, or **Cmd Z** on a Mac).
- **Zoom in** for accuracy: hold **Ctrl** (or **Cmd**) and scroll, or use **+** and **−** above the plan. **Fit page** shows the whole sheet again. To move around, choose **Pan** (or press **H**) and drag.
- **Repeated rooms:** select a room and choose **Duplicate** (**Ctrl D**) for a copy beside it. On multi-floor PDFs, **Copy to page…** puts a copy in the same place on another floor.
- **Don't colour everything.** Only trace the rooms that have AV scope. Corridors, toilets and stores can be left alone.

## 4. Check names and categories

Each new room is called "Room 1", "Room 2" and so on. Give each one a proper name, because that name appears in the legend.

1. Choose **Select** (or press **V**), then click the room on the plan, or click its name in the **Rooms** list.
2. Type the name in **Room name** and press **Enter**. Use the name or number on the architect's drawing, for example "Seminar room" or "G.01 Seminar room".
3. To change its category, choose another from the **Category** list.

![A selected room. Its name and category are in the Inspector on the right, and its corners can be dragged](images/av-category-overlay/06-room-selected.png)

To fix the shape, drag the white corner points. Gold handles adjust curves. To remove a room, select it and choose **Delete room**, or press **Delete**.

The eye button beside a room in the **Rooms** list hides it. Hidden rooms are left out of the exported PDF and its legend. This is handy for "options" you aren't ready to issue.

## 5. Fill in the legend and issue details

The legend is built for you as you draw. It groups the rooms under each category, with a numbered marker on the plan for each room.

1. Click the file name at the top of the window to open **Project details**. (It is also under **Plan legend** at the bottom of the left panel.)
2. Fill in:
   - **Project legend title**, for example the site and floor. It starts as the PDF's file name.
   - **Project legend subtitle**. It starts as "AV category overlay".
   - **Project legend notes** and **footer**, if you need them.
   - Under **Issue details**: **Drawing number**, **Revision**, **Status** (for example "For pricing"), **Issue date** and **Issued by**. Anything left blank is left off.
3. These details are used on every page. To use different text on one page, open **Edit legend text** on that page.

![Project details and issue details](images/av-category-overlay/07-project-details.png)

**Choosing what the legend shows.** Under **Plan legend**, untick any section you don't want on this page: **Rooms and colour key**, **Points**, **Routes**, **Notes and footer** or **Issue details**. For example, untick Rooms and colour key for a contractor copy, since the colours are for internal use. Room numbers stay on the plan.

**If the legend covers the drawing.** When the legend sits over drawing lines or your markup, a yellow note appears above the plan. Drag the legend to a clear area, or untick some sections to make it smaller. If it is fine where it is, choose **Keep it here**.

![The legend on the plan, with the issue details along the bottom](images/av-category-overlay/08-legend.png)

**Place the legend:** drag it on the plan to a clear area, so it doesn't cover anything important. You can also drag a room's number marker if it sits on top of something. The switch beside **Plan legend** hides the legend on that page.

**Printing in black and white?** Tick **Black and white patterns** under the Colour key. Each category gets its own hatching, so the rooms are still easy to tell apart on a mono copy.

![Black and white patterns turned on](images/av-category-overlay/10-bw-patterns.png)

## 6. Save the project and export the PDF

There are two different files. You usually want both.

![Open, Save project and Export PDF](images/av-category-overlay/11-save-export-buttons.png)

| Button | What you get | Use it for |
| --- | --- | --- |
| **Save project** (or **Ctrl S**) | A `.planmark.json` file holding the PDF and all your work | Coming back later to make changes. Open it again with **Open file**. Keep it with the job files. Older `.overlayer.json` projects open the same way. |
| **Export PDF** | A finished PDF with the colours and legend on the original plan | Filing with the scope document, and sharing internally |

Finish or cancel any room you're halfway through first, otherwise these buttons stay greyed out.

The exported PDF is the same size and scale as the original. When you print it, choose **Actual size** or **100%**, not **Fit to page**.

![The exported PDF](images/av-category-overlay/12-exported-pdf.png)

In Acrobat, Bluebeam or most PDF viewers you can switch the overlays on and off using the PDF's layers panel. The rooms and the legend each have their own layer.

> **Save often.** The tool keeps a copy of your latest work in this browser in case it closes, but that copy is only on this computer, and only for the plan you last changed. The saved project file is your real backup.

---

## Checklist before you issue

- [ ] Every room with AV scope is traced and in the right category
- [ ] No room is still called "Room 1", "Room 2" and so on
- [ ] Legend title, drawing number, revision, status and date are filled in
- [ ] Legend isn't covering anything important
- [ ] Hidden rooms are hidden on purpose
- [ ] Editable project saved with the job files
- [ ] PDF exported and checked

## Common problems

| Problem | What to do |
| --- | --- |
| **Export PDF** and **Save** are greyed out | You're halfway through drawing a room. Press **Enter** to finish it, or **Esc** to cancel it. |
| A room came out in the wrong colour | Select it and change its **Category** in the Inspector on the right. |
| A room or category is missing from the legend | Check the room's eye button in **Rooms**. The legend only lists categories that visible rooms on that page use. |
| Rooms don't quite meet | Drag a corner onto the other room's corner. It will snap into place. |
| Can't change page | Finish or cancel the room you're drawing first. |
| Export says the legend is too tall | Shorten room names and legend text, or split the rooms over more pages. |

More shortcuts and settings are in the [main README](../../README.md#keyboard-shortcuts).
