# Guide: Set the page scale and draw cable routes

Once a page has a scale, the tool can tell you room areas and the length of each cable route. This guide shows you how to set the scale, then how to draw trunking, cable tray, conduit and cable routes.

## Part 1: Set the page scale

Each page has its own scale. You only need to set it once per page.

### Measure a known distance (best)

1. Find something on the plan whose real length you know. A dimension line is best, or a long wall with a dimension written on it. The longer it is, the more accurate the scale.
2. Choose **Scale not set** above the plan, by the zoom buttons. You can also choose **Measure** under **Page scale** in the left panel.
3. Zoom in and click one end of the distance, then the other end.

   ![Measuring along a 7,200 mm dimension line](images/scale-and-routes/01-measure.png)

4. Type the real distance in the box below the plan, for example `7200 mm`, `7.2` (metres) or `720 cm`, then choose **Set scale**.

   ![Typing the real distance](images/scale-and-routes/02-real-distance.png)

### Type the drawing scale (only for true-size PDFs)

If the PDF is exactly the size it was drawn at (for example an A1 drawing at 1:100 that hasn't been shrunk to fit A3), type the scale in the **1:** box, for example `100`, and choose **Set**.

Many PDFs are printed to fit a smaller sheet, which changes the scale. If you're not sure, use **Measure**.

![Page scale, once set](images/scale-and-routes/03-scale-set.png)

**Check the scale:** select a room you know the size of. Its area is shown at the bottom of its details in the Inspector on the right. If it's clearly wrong, choose **Clear** and measure again, using a longer distance.

## Part 2: Draw cable routes

There are four route types under **Routes**: **Trunking**, **Cable tray**, **Conduit** and **Cable route**. Each is drawn in its own colour and line style.

1. Click a route type under **Routes**. The **Route** tool is now on.
2. Click the start of the run, then click at each change of direction.
3. To finish, press **Enter**, choose **Finish route**, or click the last point again.

![Cable tray along the corridor and conduit into a room](images/scale-and-routes/05-routes-on-plan.png)

To add details, choose **Select** and click a route. You can change its **Route type**, add **Notes** (for example "300 mm tray above ceiling" or "25 mm conduit in wall"), and see its **Length**.

![A selected route with its notes and length](images/scale-and-routes/04-route-properties.png)

### Add your own route types

To show something else, such as 50 mm containment or a floor duct, select **+** beside **Routes**, or **Add route type** in the Inspector while the Route tool is on. Give it a **Name**, a **Line style** (solid, dashed, dotted, dash-dot or long dash) and a **Colour**, then choose **Add**. Use the pencil beside a type to change it. A type can be removed once no routes use it. Route types are saved in the project and appear in the legend of any page that uses them.

**Tips**

- Hold **Shift** while drawing to keep runs straight and square.
- Made a mistake while drawing? Press **Backspace** to remove the last point, or **Esc** to cancel the route.
- To delete a route, select it and press **Delete**, or choose **Delete route**.
- The lengths are measured along the plan only. They don't include drops, rises or slack, so add an allowance when you're costing.

## Where it shows up

- **Rooms** show their area when you select them.
- **The legend** lists each route type on the page, with its total length.
- **The schedule** lists every route with its length, and the CSV has room areas and route lengths (see [Produce a schedule and counts](schedule.md)).
- **The exported PDF** and the **editable project** include the routes and the scale.
