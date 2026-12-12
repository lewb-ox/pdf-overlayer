# Guide: Mark power and data points for a contractor

This guide shows you how to mark up where an M&E contractor needs to put floor boxes, data outlets, power sockets, AV wall plates and display positions, with quantities, heights and notes. This is the plan that tells the contractor what to provide and where.

**Time:** 15 to 30 minutes for a typical floor.
**You need:** the floor plan as a PDF, and your design (which rooms get what).

> **Tip:** trace the rooms first, as in [Colour a plan by AV category](av-category-overlay.md), even if the contractor doesn't need the colours. The schedule uses the rooms to group the points ("3 floor boxes in the Seminar room"), and the room names help the contractor find their way around.

## The steps at a glance

1. [Choose a point type and place the points](#1-choose-a-point-type-and-place-the-points)
2. [Add quantities, heights and notes](#2-add-quantities-heights-and-notes)
3. [Add callouts for anything that needs explaining](#3-add-callouts-for-anything-that-needs-explaining)
4. [Check the counts](#4-check-the-counts)
5. [Export the contractor PDF](#5-export-the-contractor-pdf)

---

## 1. Choose a point type and place the points

1. In the left-hand panel, scroll to **Points**. There are five types: **Floor box (FB)**, **Data outlet (D)**, **Power socket (P)**, **AV wall plate (WP)** and **Display position (DISP)**.
2. Click a type. The **Point** tool is now on, ready to place that type.
3. Click the plan wherever one is needed. Keep clicking to place more of the same type.
4. Click another type to switch, or press **Esc** when you've finished.

![The Points list. The number on the right is how many are on this page](images/contractor-points/01-point-types.png)

Each point shows its code on the plan. You can change a type's colour with the coloured square beside it, for example to tell power from data at a glance.

The **Inspector** on the right shows which type you are placing. You can switch type there too.

### Add your own point types

If you need something the five types don't cover, such as a ceiling speaker or an HDMI wall plate:

1. Select **+** beside **Points**, or choose **Add point type** in the Inspector while the Point tool is on.
2. Type a **Name** (for example "Ceiling speaker") and a short **Code on plan** of up to six letters (for example "SPK"). Pick a **Colour**.
3. Choose **Add**. The new type is selected, ready to place.

To rename a type or change its code, select the pencil beside it in the Inspector. A type can be removed once none are placed on the plan. Your types are saved in the project, and any type used on a page is listed in that page's legend.

To use proper drawing symbols instead of these codes, see [Use the symbol library](symbol-library.md).

## 2. Add quantities, heights and notes

1. Choose **Select** (or press **V**) and click a point.
2. In the **Inspector** on the right, fill in:
   - **Quantity**: how many at this position. A floor box with 2 shows as "FB×2" on the plan.
   - **Mounting height**: for example "450 mm AFF" (above finished floor), "Floor" or "Ceiling".
   - **Notes**: what the contractor needs to provide, for example "2 × Cat6A, 1 × twin 13A, 1 × HDMI".
3. To change what kind of point it is, pick another **Point type**.

![A selected floor box with its quantity, height and notes](images/contractor-points/02-point-properties.png)

**Move a point** by dragging it. **Delete a point** by selecting it and pressing **Delete**, or choosing **Delete point**.

![Points on the plan](images/contractor-points/03-points-on-plan.png)

**Tips**

- Be specific in the notes. The contractor prices and installs from what you write, and the notes go into the schedule.
- Use the same wording every time, for example always "Cat6A", never "Cat 6a" one time and "CAT6A" the next. That makes the schedule easier to read and total.
- Zoom in (**Ctrl** and scroll, or **Cmd** and scroll on a Mac) to place points accurately against walls.

## 3. Add callouts for anything that needs explaining

A callout is a note in a box with an arrow pointing at something. Use it for anything that doesn't fit in a point's notes, such as how something is to be fixed, or where a service comes in.

1. Select **Callout** in the toolbar (or press **T**).
2. Click the spot the arrow should point to.
3. Click where the note box should go.
4. Type the note and choose **Add callout**.

![Typing a callout](images/contractor-points/04-callout-editor.png)

![The finished callout](images/contractor-points/05-callout.png)

To change a callout, select it and drag the box or the arrow tip. Double-click the box to edit the text. A note can be up to 500 characters.

## 4. Check the counts

The legend on the plan lists every point type with a count for that page, and every route type with its length.

![The legend, with the point counts and routes below the rooms](images/contractor-points/06-legend.png)

For a full list by room, open **Schedule and counts**. See [Produce a schedule and counts](schedule.md).

## 5. Export the contractor PDF

1. Fill in the **Project details** and issue details under **Plan legend**, as in [step 5 of the AV category guide](av-category-overlay.md#5-fill-in-the-legend-and-issue-details). A status such as "For pricing" or "For construction" tells the contractor what the drawing is for.
2. Select **Save project** (the disk icon) to keep a copy you can change later.
3. Select **Export PDF**.

![A finished services plan](images/contractor-points/07-services-plan.png)

The room colours and the AV category names will be on the contractor's copy too. That's fine: they help the contractor find each room, and they don't need to understand what the categories mean. If you'd like the contractor to also have a schedule, tick **Add the schedule to the end of the exported PDF** in **Schedule and counts** before exporting.

## Checklist before you issue to a contractor

- [ ] Every point has the right type and quantity
- [ ] Heights are filled in wherever they matter
- [ ] Notes say exactly what's needed (cable type, number of outlets, faceplate)
- [ ] The schedule has nothing "Not in a marked room" that should be in a room
- [ ] Containment routes are drawn, if the contractor is providing them (see [Set the page scale and draw cable routes](scale-and-routes.md))
- [ ] Drawing number, revision, status and date are filled in
- [ ] Editable project saved with the job files
