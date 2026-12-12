# Guide: Send your markup to a CAD user (DXF)

Some contractors and designers want your markup as CAD linework, so they can put it into their own drawing. **Export for CAD**, in the menu beside Export PDF, makes a DXF file, which AutoCAD and other CAD software can open.

Most of the time a PDF is all a contractor needs. Only do this if someone asks for a DXF or for "CAD".

## Make the DXF

1. Open the menu beside **Export PDF** and choose **Export for CAD (DXF)**.
2. Choose the **Page** to export. Each DXF holds one page.
3. Choose the **Units**:
   - **Real-world mm (model space)**: the usual choice. Your markup comes out at full size, in millimetres. This needs a page scale (see [Set the page scale and draw cable routes](scale-and-routes.md)).
   - **Sheet mm** or **Sheet inches (paper space)**: your markup comes out at the size of the printed sheet. Only use these if the CAD user asks for paper space.
4. Select **Download DXF**.

![The Export for CAD window](images/cad-export/01-export-for-cad.png)

## What to tell the CAD user

Copy this into your email:

> The DXF has our markup on separate layers named PDFO-… (rooms, points, routes, callouts and revision clouds). Insert or attach it at 0,0. It's in millimetres, measured from the bottom-left corner of the plan, so you may need to move it to line up with your drawing.

Rooms come out as outlines, without the colour fill. Everything else keeps its colour as closely as AutoCAD allows.

## The DWG save tool

Under **Advanced** in the same window is an experimental option for adding rooms straight into an AutoCAD DWG. It needs extra software and some CAD knowledge, so ask for help before using it. The details are in the [main README](../../README.md#adding-the-rooms-to-a-dwg-experimental).
