# Guide: Produce a schedule and counts

The schedule lists every point you've placed, grouped by the room it's in, then every cable route with its length. Use it to check your work, to give the contractor a list to price from, and for costing.

**You need:** a plan with points on it (see [Mark power and data points for a contractor](contractor-points.md)). Rooms make the schedule much more useful, and a page scale adds room areas and route lengths.

## Open the schedule

Under **Points** in the left panel, select **Schedule and counts**.

![The Schedule and counts window](images/schedule/01-schedule.png)

At the top is a total for each point type. Below that, each point has a row with its page, room, type, quantity, mounting height and notes. Routes come after the points, with a total length for each route type.

## How points are matched to rooms

- A point belongs to the room whose outline it sits inside.
- If rooms overlap, it goes to the smallest one.
- Points outside every room are listed as **Not in a marked room**. Check these. Usually it means a point was placed just outside a wall, or that room hasn't been traced.
- Rooms with no points are listed too, so you can spot a room you forgot.
- Hidden rooms don't count. Points in a hidden room show as "Not in a marked room".

## Download it for Excel

Select **Download schedule (CSV)**. Open the file in Excel or any spreadsheet app.

The spreadsheet has these columns: Page, Room no., Room, Category, Room area (m²), Code, Item, Quantity, Mounting height, Length (m) and Notes.

The **Category** column holds the AV category of each room, so you can use the spreadsheet for internal costing. If you send the spreadsheet to a contractor, you can delete that column first.

Room areas and route lengths are only filled in once the page has a scale. See [Set the page scale and draw cable routes](scale-and-routes.md).

## Add it to the exported PDF

Tick **Add the schedule to the end of the exported PDF**. The next time you select **Export PDF**, the schedule is added as extra A4 landscape pages after the plan. The setting is saved with the project, so it stays on until you untick it.

## Tips

- Open the schedule before every issue. It's the quickest way to catch a missing quantity or a point in the wrong room.
- Keep point notes consistent, so the spreadsheet can be sorted and totalled easily.
