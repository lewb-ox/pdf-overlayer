"""Write native paper-space overlays into a new DWG using ODA File Converter."""

import argparse
from collections import Counter
from io import StringIO
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

import ezdxf
from ezdxf import colors
from ezdxf.lldxf.tagwriter import TagCollector, TagWriter
from ezdxf.math import Bezier


APP_ID = "PDF_OVERLAYER"
FORMAT = "ACAD2018"


def convert(converter, source, target_dir, extension):
    target_dir.mkdir()
    result = subprocess.run(
        [str(converter), str(source.parent), str(target_dir), FORMAT,
         extension.upper(), "0", "0", source.name],
        capture_output=True, text=True, errors="replace", timeout=180,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    target = target_dir / source.with_suffix("." + extension).name
    if result.returncode or not target.is_file() or not target.stat().st_size:
        raise ValueError(f"ODA could not convert the drawing to {extension.upper()} "
                         f"(exit {result.returncode}). {result.stderr.strip()}")
    return target


def read_dxf(source):
    doc = ezdxf.readfile(source)
    if doc.audit().errors:
        raise ValueError("The drawing did not pass the DXF audit.")
    # Return the original read, since auditing can modify the in-memory drawing.
    return ezdxf.readfile(source)


def point(data):
    x, y = data["x"], data["y"]
    if any(type(v) not in (float, int) or not math.isfinite(v) for v in (x, y)):
        raise ValueError("Overlay coordinates must be finite numbers.")
    return x, y


def outline(vertices):
    corners = [point(vertex) for vertex in vertices]
    if len(set(corners)) < 3:
        raise ValueError("An overlay needs at least three distinct corners.")
    if corners[0] == corners[-1]:
        raise ValueError("Leave the last corner open. The boundary closes automatically.")
    path = [corners[0]]
    for index in [*range(1, len(corners)), 0]:
        end = corners[index]
        control = vertices[index].get("control")
        if control is None:
            path.append(end)
        else:
            # Match the editor's quadratic curve. Use the same flattened path
            # for both the closed polyline and its hatch boundary.
            start = corners[index - 1]
            curve = Bezier([start, point(control), end])
            path.extend((v.x, v.y) for v in list(curve.approximate(32))[1:])
    path.pop()
    origin_x, origin_y = path[0]
    translated = [(x - origin_x, y - origin_y) for x, y in path]
    area = math.fsum(x * next_y - y * next_x
                     for (x, y), (next_x, next_y) in zip(translated, translated[1:] + translated[:1]))
    if not math.isfinite(area) or area == 0:
        raise ValueError("An overlay boundary must enclose an area.")
    return path


def add_overlays(doc, overlays):
    if not overlays:
        raise ValueError("Provide at least one overlay.")
    layer = APP_ID
    suffix = 1
    while layer in doc.layers:
        suffix += 1
        layer = f"{APP_ID}_{suffix}"
    layer_entry = doc.layers.new(layer)
    appid_entry = doc.appids.new(APP_ID) if APP_ID not in doc.appids else None
    by_block = {}
    for index, overlay in enumerate(overlays, 1):
        layout = doc.layouts.get(overlay["layout"])
        if layout is None or layout.is_modelspace:
            raise ValueError(f"Unknown paper-space layout: {overlay['layout']}")
        boundary = outline(overlay["vertices"])
        color = overlay["color"]
        opacity = overlay["opacity"]
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
            raise ValueError("Overlay color must be a six-digit hex color.")
        if type(opacity) not in (int, float) or not 0 <= opacity <= 1:
            raise ValueError("Overlay opacity must be between 0 and 1.")
        rgb = colors.RGB.from_hex(color)
        attrs = {"layer": layer, "true_color": colors.rgb2int(rgb)}
        hatch = layout.add_hatch(dxfattribs=attrs)
        hatch.paths.add_polyline_path(boundary, is_closed=True)
        hatch.transparency = 1 - opacity
        edge = layout.add_lwpolyline(boundary, close=True, dxfattribs=attrs)
        for entity in (hatch, edge):
            entity.set_xdata(APP_ID, [(1071, index)])
        by_block.setdefault(layout.block_record.dxf.name.lower(), []).extend((hatch, edge))
    return layer, layer_entry, appid_entry, by_block


def dxf_records(stream):
    record = []
    for code_line in stream:
        value_line = stream.readline()
        if not value_line:
            raise ValueError("Unexpected end of DXF tag.")
        code = int(code_line)
        if code == 0 and record:
            yield record
            record = []
        record.append((code, code_line, value_line))
    if record:
        yield record


def write_overlay_dxf(source, output, layer_entry, appid_entry, by_block, handle_seed):
    """Insert just the new records into ODA's ASCII DXF without reserializing it."""
    tables = {b"LAYER": [layer_entry]}
    if appid_entry is not None:
        tables[b"APPID"] = [appid_entry]
    blocks = {name.encode("utf-8"): entities for name, entities in by_block.items()}
    section = table = block = None
    wrote_seed = False

    def write_entities(stream, entities):
        if entities:
            tags = StringIO()
            writer = TagWriter(tags, dxfversion="AC1032")
            for entity in entities:
                entity.export_dxf(writer)
            stream.write(tags.getvalue().encode("ascii"))

    with source.open("rb") as original, output.open("wb") as edited:
        for record in dxf_records(original):
            kind = record[0][2].strip() if record[0][0] == 0 else None
            name = next((value.strip() for code, _, value in record if code == 2), None)
            if kind == b"SECTION":
                section = name
                if section == b"HEADER":
                    for index, (code, _, value) in enumerate(record[:-1]):
                        if code == 9 and value.strip() == b"$HANDSEED":
                            seed_code, raw_code, old_seed = record[index + 1]
                            if seed_code != 5:
                                raise ValueError("Invalid DXF handle seed.")
                            seed = max(int(old_seed, 16), int(handle_seed, 16))
                            record[index + 1] = (5, raw_code, f"{seed:X}\n".encode("ascii"))
                            wrote_seed = True
                            break
            elif kind == b"TABLE":
                table = name
                if table in tables:
                    for index, (code, raw_code, value) in enumerate(record):
                        if code == 70:
                            count = int(value) + len(tables[table])
                            record[index] = (70, raw_code, f"{count}\n".encode("ascii"))
                            break
            elif kind == b"ENDTAB":
                write_entities(edited, tables.pop(table, ()))
            elif kind == b"BLOCK":
                block = name.lower() if name else None
            elif kind == b"ENDBLK" and block != b"*paper_space":
                write_entities(edited, blocks.pop(block, ()))
            elif kind == b"ENDSEC" and section == b"ENTITIES":
                write_entities(edited, blocks.pop(b"*paper_space", ()))
            for _, code_line, value_line in record:
                edited.write(code_line)
                edited.write(value_line)
    if tables or blocks or not wrote_seed:
        raise ValueError("Could not locate all overlay insertion points in the DXF.")


def drawing_inventory(doc, excluded_layer=None):
    def signature(entities):
        return Counter(
            (entity.dxf.handle, entity.dxftype(), entity.dxf.get("layer"))
            for entity in entities
            if excluded_layer is None or entity.dxf.get("layer") != excluded_layer
        )

    return (
        [(layout.name, layout.dxf.taborder, signature(layout)) for layout in doc.layouts],
        {block.name: (block.block.dxf.flags, block.block.dxf.xref_path, signature(block))
         for block in doc.blocks},
        {layer.dxf.name for layer in doc.layers if layer.dxf.name != excluded_layer},
    )


def overlay_geometry(doc, layer):
    result = {}
    for layout in doc.layouts:
        for entity in layout.query("HATCH LWPOLYLINE"):
            if entity.dxf.layer != layer:
                continue
            key = layout.name, entity.get_xdata(APP_ID)[0].value, entity.dxftype()
            if key in result:
                raise ValueError("The reopened drawing contains duplicate overlay entities.")
            if entity.dxftype() == "HATCH":
                path, = entity.paths
                points = [tuple(vertex[:2]) for vertex in path.vertices]
                closed = bool(path.is_closed and entity.dxf.solid_fill)
            else:
                points = [tuple(vertex) for vertex in entity.get_points("xy")]
                closed = entity.closed
            result[key] = (points, closed, entity.dxf.true_color, entity.transparency)
    return result


def verify_overlays(expected, actual):
    if expected.keys() != actual.keys():
        raise ValueError("The reopened DWG is missing overlay entities on their expected layouts.")
    for key, (points, closed, color, transparency) in expected.items():
        saved_points, saved_closed, saved_color, saved_transparency = actual[key]
        if (
            (closed, color, transparency) != (saved_closed, saved_color, saved_transparency)
            or len(points) != len(saved_points)
            or any(math.dist(a, b) > 1e-7 for a, b in zip(points, saved_points))
        ):
            raise ValueError(f"Overlay {key[1]} changed when saved on {key[0]}.")


def verify_existing_entities(original, reopened):
    # ODA can assign new handles to non-graphical objects such as table styles.
    missing = Counter(obj.dxftype() for obj in original.objects) - Counter(
        obj.dxftype() for obj in reopened.objects
    )
    if missing:
        raise ValueError(f"The round trip lost drawing objects: {', '.join(sorted(missing))}.")
    for layout in original.layouts:
        after = reopened.layouts.get(layout.name)
        before_plot, after_plot = layout.dxf.all_existing_dxf_attribs(), after.dxf.all_existing_dxf_attribs()
        for settings in (before_plot, after_plot):
            # ODA uses both values for a layout with no printer set.
            if settings.get("plot_configuration_file") in {"none_device", ""}:
                settings.pop("plot_configuration_file")
        if before_plot != after_plot:
            raise ValueError(f"The round trip changed layout settings for {layout.name}.")
    for block in original.blocks:
        for before in block:
            after = reopened.entitydb[before.dxf.handle]
            old_tags = geometry_tags(before, original.dxfversion)
            new_tags = geometry_tags(after, reopened.dxfversion)
            if len(old_tags) != len(new_tags) or not all(
                old.code == new.code and (
                    old.value == new.value
                    or isinstance(old.value, float) and isinstance(new.value, float)
                    and math.isclose(old.value, new.value, rel_tol=0, abs_tol=1e-7)
                )
                for old, new in zip(old_tags, new_tags)
            ):
                raise ValueError(f"The round trip changed {before.dxftype()} entity {before.dxf.handle}.")


def geometry_tags(entity, version):
    tags = TagCollector.dxftags(entity, version)
    if entity.dxftype() == "INSERT":
        # ODA can omit explicit unit scales, which are the DXF defaults.
        return [tag for tag in tags if not (tag.code in {41, 42, 43} and tag.value == 1)]
    return tags


def save_dwg(converter, source, output, overlays):
    if source.suffix.lower() not in {".dwg", ".dxf"} or output.suffix.lower() != ".dwg":
        raise ValueError("Use a DWG or DXF source and a .dwg output.")
    if output.exists():
        raise FileExistsError(f"Choose a new output filename: {output}")

    with tempfile.TemporaryDirectory(prefix=".overlayer-", dir=output.parent) as directory:
        work = Path(directory)
        source_dir = work / "source"
        source_dir.mkdir()
        original = source_dir / ("drawing" + source.suffix.lower())
        shutil.copyfile(source, original)
        original = convert(converter, original, work / "baseline", "dxf")
        doc = read_dxf(original)
        baseline = drawing_inventory(doc)

        layer, layer_entry, appid_entry, blocks = add_overlays(doc, overlays)
        expected = overlay_geometry(doc, layer)
        edit_dir = work / "edit"
        edit_dir.mkdir()
        edited = edit_dir / "drawing.dxf"
        write_overlay_dxf(original, edited, layer_entry, appid_entry, blocks, str(doc.entitydb.handles))
        saved_dwg = convert(converter, edited, work / "saved", "dwg")
        with saved_dwg.open("rb") as handle:
            if handle.read(6) != b"AC1032":
                raise ValueError("The converter did not return an AutoCAD 2018 DWG.")
        reopened = read_dxf(convert(converter, saved_dwg, work / "reopened", "dxf"))
        if drawing_inventory(reopened, layer) != baseline:
            raise ValueError("The round trip changed the existing drawing inventory.")
        # Re-read the baseline without the newly added entities.
        verify_existing_entities(ezdxf.readfile(original), reopened)
        verify_overlays(expected, overlay_geometry(reopened, layer))

        # Publish only after validation, and fail if someone created the output
        # after the first existence check. Both paths are on the same volume.
        if os.name == "nt":
            saved_dwg.rename(output)
        else:
            os.link(saved_dwg, output)
    return layer


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--converter", type=Path, required=True, help="Path to ODAFileConverter.exe")
    parser.add_argument("source", type=Path, help="Source DWG or DXF")
    parser.add_argument("overlays", type=Path, help="JSON array of overlays in paper-space coordinates")
    parser.add_argument("output", type=Path, help="Path for the verified DWG copy")
    args = parser.parse_args()
    try:
        overlays = json.loads(args.overlays.read_text(encoding="utf-8-sig"))
        layer = save_dwg(args.converter.resolve(), args.source.resolve(), args.output.resolve(), overlays)
    except (OSError, ValueError, KeyError, TypeError, subprocess.TimeoutExpired, ezdxf.DXFError) as error:
        parser.exit(1, f"DWG save failed: {error}\n")
    print(f"Saved and reopened {args.output} (overlay layer {layer})")


if __name__ == "__main__":
    main()
