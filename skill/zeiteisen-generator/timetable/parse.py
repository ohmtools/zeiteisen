#!/usr/bin/env python3
"""Draft a .timetable file from a TH Nürnberg timetable PDF (Stundenplan).

Usage:
    python3 timetable/parse.py <timetable.pdf> [--outdir DIR]

What it does (see instructions.md in this folder for the rules it implements):
  1. Renders the page at 300 dpi (pdftoppm) and finds every outlined box
     (thin rectangular outlines of any saturated colour) and, inside the
     grid, every box filled with such a colour. Boxes that share an edge are
     told apart where each has a title.
  2. Uses boxes labelled with a time range (8:00-9:30, 8.00 - 9.30, ...) as
     the row grid and boxes labelled with a day (German or English, plus a
     Saturday/block column) as day columns.
  3. Assigns text-layer lines (pdftotext -bbox-layout) to boxes by centre,
     after cutting those that run on from one box into the next.
  4. Parses each box (prefix, NAME:KIND:GROUP, brackets, professors, room,
     #bei Bedarf) and converts box edges to times (linear interpolation,
     rounded to 15 min, gaps snap to the nearer row boundary, for boxes that
     share an edge to the row the class is in). A cell that prints dates is
     only reported (instructions rule 9).
  5. Cross-checks: red pixels in a box must match a printed repeat prefix,
     every text inside the grid must lie in a detected box, and no class may
     stand on a later page (only the first is read).
  6. Prints a review table and a list of ISSUES, and writes
     <outdir>/timetable_<code>_<half><year>.timetable.

It was built on one faculty's layout (see instructions.md in this folder,
"Reference layout"). Other layouts may need the options below, or manual
work. It is a drafting aid, not an oracle. Always look at the rendered page (the
PNG is written next to the output as <code>_page.png) and check the review
table against it. Exit code 0 = no issues found; 2 = issues found (resolve
them, usually by asking the user, before delivering); 1 = could not parse;
3 = something it needs is missing (install it and run again).
Needs: poppler-utils, pillow, numpy, scipy.
"""

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path
from xml.etree import ElementTree as ET

try:
    import numpy as np
    from PIL import Image
    from scipy import ndimage
except ImportError as exc:
    print(
        f"{exc.name} missing: run `pip install numpy pillow scipy --break-system-packages`"
    )
    sys.exit(3)

DPI = 300
SCALE = DPI / 72
DAYS = {
    "montag": "monday",
    "monday": "monday",
    "mo": "monday",
    "dienstag": "tuesday",
    "tuesday": "tuesday",
    "di": "tuesday",
    "mittwoch": "wednesday",
    "wednesday": "wednesday",
    "mi": "wednesday",
    "donnerstag": "thursday",
    "thursday": "thursday",
    "do": "thursday",
    "freitag": "friday",
    "friday": "friday",
    "fr": "friday",
}
OTHER_DAY = re.compile(r"samstag|saturday|block|n\.\s*v\.", re.I)
TITLE = re.compile(r"\S:[^\W\d]")  # "MOD1:SU"
DAY_ORDER = ["monday", "tuesday", "wednesday", "thursday", "friday", "other"]


def _schema_enums():
    """Allowed kinds and weekly repeat types come from timetable/schema.json, so
    a schema update is picked up without editing this script."""
    schema = json.loads(
        (Path(__file__).resolve().parent / "schema.json").read_text(encoding="utf-8")
    )
    item = schema["items"]["properties"]
    kinds = tuple(item["kind"]["items"]["enum"])
    types = ()
    for branch in item["repeat"]["oneOf"]:
        enum = branch["properties"]["type"].get("enum")
        if enum:
            types = tuple(t for t in enum if t != "A")
    return kinds, types


KINDS, PREFIXES = _schema_enums()
ROOM = re.compile(r"\b[A-Z]{2,3}\.\d{2,4}[a-z]?\b")
TIME_LABEL = re.compile(
    r"^(\d{1,2})[:.](\d{2})\s*(?:-|–|bis)\s*(\d{1,2})[:.](\d{2})(?:\s*Uhr)?$"
)
TIME_RANGE = re.compile(r"\d{1,2}[:.]\d{2}\s*(?:-|–|bis)\s*\d{1,2}[:.]\d{2}")
# "10.10.", "10.10.2026", "10. Oktober", "2026-10-10", or the word before a list of dates
PRINTED_DATE = re.compile(
    r"\bTermine?\b|\b\d{4}-\d{2}-\d{2}\b"
    r"|\b\d{1,2}\.\s?(?:\d{1,2}\.\s?(?:\d{4}|\d{2})?(?!\d)"
    r"|(?:Jan|Feb|Mär|Apr|Mai\b|Jun|Jul|Aug|Sep|Okt|Nov|Dez))"
)
BORDER = 5  # px of a box's outline below its content, compensates label vs box edge
# an instructor's name whose rest stands on the next line; a text layer can hold its hyphen as
# U+2010, U+2011 or a soft hyphen
BROKEN_OFF = re.compile(r"\w[-\u2010\u2011\u00ad]$")
# "INFO " where this script writes it, not in the cell text a message quotes
DECIDED = re.compile(r"(?:(?:\w+ )?box@\S+: )?INFO ")
PLACEHOLDER = re.compile(r"N\.?\s?N\b|NN")  # "NN_12", "N.N."
ON_DEMAND = re.compile(r"(?:#\s*)?\bbei\s+Bedarf", re.I)
# characters a file name cannot hold (SKILL.md, "File names")
FORBIDDEN_NAME = re.compile(r'[<>:"/\\|?*\x00-\x1f\x7f]+')
# A bracket hint with a trailing programme code (another timetable), e.g. "MOD:SU XYZ4".
PROGRAMME_SUFFIX = re.compile(r"^(\S+)\s+(\S+)$")


def day_of(label):
    t = label.strip().lower().rstrip(".")
    if t in DAYS:
        return DAYS[t]
    if OTHER_DAY.search(label) and not TITLE.search(label):
        return "other"
    return None


def render(pdf, workdir):
    stem = Path(workdir) / "page"
    subprocess.run(
        ["pdftoppm", "-r", str(DPI), "-png", "-f", "1", "-l", "1", str(pdf), str(stem)],
        check=True,
    )
    png = sorted(Path(workdir).glob("page*.png"))[0]
    return png, np.array(Image.open(png).convert("RGB")).astype(int)


def cells(outline):
    """The rectangles the lines of an outline enclose, their lines included."""
    lab, _ = ndimage.label(~outline)
    height, width = outline.shape
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
        enclosed = y0 > 0 and x0 > 0 and y1 < height and x1 < width
        if enclosed and min(y1 - y0, x1 - x0) >= 30 and (lab[sl] == i).mean() > 0.9:
            out.append((x0, y0, x1, y1))
    line = min((min(x0, y0) for x0, y0, _, _ in out), default=0)
    return [(x0 - line, y0 - line, x1 + line, y1 + line) for x0, y0, x1, y1 in out]


def filled_cells(outline):
    """The cells filled with the colour of the lines around them, which therefore enclose nothing."""
    holes, _ = ndimage.label(~outline)
    text = [i for i, sl in enumerate(ndimage.find_objects(holes), 1) if min(outline[sl].shape) < 30]
    blobs = ndimage.binary_opening(outline | np.isin(holes, text), np.ones((25, 25)))
    found = ndimage.find_objects(ndimage.label(blobs)[0])
    return [(x.start, y.start, x.stop, y.stop) for y, x in found if min(outline[y, x].shape) >= 30]


def find_boxes(img):
    """Thin rectangular outlines of any saturated colour (or dark lines as fallback),
    and separately what is filled with it. The caller places the solid ones: a
    logo or a marker is solid too. Boxes that share an edge are one outline: the third
    value holds the cells of every outline that has several, those filled with its colour last."""
    sat = img.max(axis=2) - img.min(axis=2)
    for mask in (sat > 120, img.max(axis=2) < 90):
        lab, _ = ndimage.label(mask)
        out, solid, shared = [], [], {}
        for i, sl in enumerate(ndimage.find_objects(lab), 1):
            y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
            h, w = y1 - y0, x1 - x0
            if h < 40 or w < 40:
                continue
            filled = (lab[sl] == i).sum()
            if filled < 0.35 * h * w:  # an outline, not a filled blob or text
                out.append((x0, y0, x1, y1))
                parts = cells(lab[sl] == i)
                if len(parts) > 1:
                    parts += filled_cells(lab[sl] == i)
                    shared[out[-1]] = [(x0 + a, y0 + b, x0 + c, y0 + d) for a, b, c, d in parts]
            else:
                solid.append((x0, y0, x1, y1))
        if len(out) >= 10:
            return sorted(out, key=lambda t: (t[0], t[1])), solid, shared
    return [], [], {}


BOUNDS = {"x0": "xMin", "y0": "yMin", "x1": "xMax", "y1": "yMax"}


def line_of(words):
    """A line of text from its words, with the bounds of all of them."""
    return {
        "text": " ".join(w["text"] or "" for w in words),
        **{b: (min if b in ("x0", "y0") else max)(w[b] for w in words) for b in BOUNDS},
        "words": words,
    }


def plain(text):
    """Text as it reads (as in degree/parse_studyplan.py): umlauts and ligatures that a PDF writes in
    parts or as one sign, and hyphens that only look like "-"."""
    text = re.sub("[\ufb00-\ufb06]", lambda m: unicodedata.normalize("NFKC", m[0]), text)
    return re.sub("[\u00ad\u2010\u2011]", "-", unicodedata.normalize("NFC", text))


UNREAD = "\ufffd"  # a sign of which the PDF does not tell what it stands for


def text_lines(pdf):
    xml = subprocess.run(
        ["pdftotext", "-enc", "UTF-8", "-bbox-layout", "-f", "1", "-l", "1", str(pdf), "-"],
        capture_output=True,
        encoding="utf-8",
        check=True,
    ).stdout
    # pdftotext leaves in signs without a meaning, which no XML may hold
    xml = re.sub("[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", UNREAD, xml)
    root = ET.fromstring(re.sub(r'xmlns="[^"]+"', "", xml))
    lines = []
    for ln in root.iter("line"):
        ws = [w for w in ln.iter("word") if (w.text or "").strip(UNREAD)]
        if not ws:
            continue
        words = [
            {"text": plain(w.text), **{b: float(w.get(k)) * SCALE for b, k in BOUNDS.items()}}
            for w in ws
        ]
        lines.append(line_of(words))
    return lines


def ask_about_later_pages(pages, class_title, issues):
    """Only the first page is read; `pages`: the plain text of the others."""
    for n, text in enumerate(pages, 2):
        if not text.strip():
            issues.append(f"page {n} has no text (a scan?) and was not read; look at it, it may hold classes")
        elif class_title.search(text):
            issues.append(f"page {n} holds classes too, but only page 1 is read; do that page by hand")


def later_pages(pdf):
    """The plain text of every page after the first."""
    text = subprocess.run(
        ["pdftotext", "-enc", "UTF-8", str(pdf), "-"],
        capture_output=True,
        encoding="utf-8",
        check=True,
    ).stdout
    return plain(text).rstrip("\n").removesuffix("\f").split("\f")[1:]


def inside(line, box):
    x0, y0, x1, y1 = box
    cx, cy = (line["x0"] + line["x1"]) / 2, (line["y0"] + line["y1"]) / 2
    return x0 < cx < x1 and y0 < cy < y1


def direction(line, others):
    """Which way a line is read: "right", "up" or "down" (rotated text). A short word ("Li") is
    as high as it is wide: it is read like the longest of the `others` in its box. Up or down
    only a line of several words tells."""

    def is_turned(l):
        return l["y1"] - l["y0"] > l["x1"] - l["x0"]

    def length(l):
        return len(l["text"])

    longest = max([line, *others], key=length) if length(line) < 4 else line
    if not is_turned(longest):
        return "right"
    if len(longest["words"]) < 2:
        longest = max((l for l in others if is_turned(l) and len(l["words"]) > 1), key=length, default=longest)
    return "down" if longest["words"][0]["y0"] < longest["words"][-1]["y0"] else "up"


def reading_span(word, way):
    """Where a word starts and ends in the direction it is read (negative upwards)."""
    if way == "right":
        return word["x0"], word["x1"]
    return (word["y0"], word["y1"]) if way == "down" else (-word["y1"], -word["y0"])


def height_span(line, way):
    """The extent of a line across the direction it is read."""
    return (line["y0"], line["y1"]) if way == "right" else (line["x0"], line["x1"])


def overlap(a, b, way):
    """Whether two words of one height lie over each other by more than rounding."""
    (low, high), (b_low, b_high) = height_span(a, way), height_span(b, way)
    (start, end), (b_start, b_end) = reading_span(a, way), reading_span(b, way)
    return abs(low + high - b_low - b_high) < high - low and min(end, b_end) - max(start, b_start) > 3


def lines_by_box(lines, boxes, issues):
    """The lines as the boxes hold them. pdftotext makes one line of words that stand close
    together, also across the edge of a box, and can then leave the rest of a name on a line of
    its own. A word belongs to the box it starts in; where words can have run into the next box,
    that is an issue."""
    out, pieces, cuts, overruns = [], [], [], []

    def box_at(word, way, along):
        x, y = (word["x0"] + word["x1"]) / 2, (word["y0"] + word["y1"]) / 2
        x, y = (along, y) if way == "right" else (x, abs(along))
        return next((b for b in boxes if b[0] < x < b[2] and b[1] < y < b[3]), None)

    def join(piece, way, box):
        """Add a piece to the text it goes on from in its box; whether there is such text."""
        start = reading_span(piece["words"][0], way)[0]
        low, high = height_span(piece, way)
        for i, (l, l_way) in enumerate(out):
            gap = start - reading_span(l["words"][-1], way)[1]
            l_low, l_high = height_span(l, way)
            level = l_way == way and abs(l_low - low) < 3 and abs(l_high - high) < 3
            if level and -1 < gap < 0.6 * (high - low) and inside(l, box):
                out[i] = (line_of(l["words"] + piece["words"]), way)
                return True
        return False

    for l in lines:
        home = next((b for b in boxes if inside(l, b)), None)
        way = direction(l, [o for o in lines if home and inside(o, home)])
        parts, box = [[]], None
        for w in l["words"]:
            start, end = reading_span(w, way)
            here, after = box_at(w, way, start + 1), box_at(w, way, end)
            if here and box and here != box:
                parts.append([])
            box = here or box
            parts[-1].append(w)
            if after and box and after != box:
                overruns.append((after, end, w, way))
        for i, words in enumerate(parts):
            pieces.append((line_of(words) if len(parts) > 1 else l, way, i > 0))
    pieces.sort(key=lambda p: reading_span(p[0]["words"][0], p[1])[0])
    for piece, way, cut in pieces:
        box = next((b for b in boxes if inside(piece, b)), None)
        if not (box and join(piece, way, box)):
            out.append((piece, way))
            if cut and box:
                cuts.append((box, piece, way))

    def held(box, way):
        return [l for l, l_way in out if l_way == way and inside(l, box)]

    for box, piece, way in cuts:
        start = reading_span(piece["words"][0], way)[0]
        others = [l for l in held(box, way) if l["words"][0] is not piece["words"][0]]
        if not any(abs(reading_span(l["words"][0], way)[0] - start) < 4 for l in others):
            issues.append(
                f"text {piece['text']!r} at the edge of box@x{box[0]},y{box[1]} was read as its own, "
                f"but can have run into it from the box before; check the image"
            )
    for box, end, word, way in overruns:
        low, high = height_span(word, way)
        spans = [height_span(l, way) for l in held(box, way)]
        reached = any(end > reading_span(l["words"][0], way)[0] - 2 for l in held(box, way))
        if reached and not any(a < high and low < b for a, b in spans):
            issues.append(
                f"text {word['text']!r} runs into box@x{box[0]},y{box[1]}, which has no text of its own "
                f"there; it may hold text of both, check the image"
            )
    for box in boxes:
        words = [(w, way) for l, way in out if inside(l, box) for w in l["words"]]
        mixed = [a["text"] for a, way in words if any(b is not a and overlap(a, b, way) for b, _ in words)]
        if mixed:
            issues.append(
                f"words {mixed} lie over each other in box@x{box[0]},y{box[1]}; text of the box beside it "
                f"can have run into it, check the names in both by the image"
            )
    return [l for l, _ in out]


def holds(box, other):
    """The centre of the box `other` lies in `box`."""
    return inside(dict(zip(("x0", "y0", "x1", "y1"), other)), box)


def area(box):
    return (box[2] - box[0]) * (box[3] - box[1])


def to_min(hour, minute):
    return int(hour) * 60 + int(minute)


def edge_to_time(y, rows, starts, tol=8):
    """rows: list of (top_y, bottom_y, start_min, end_min) from top to bottom. An edge between two
    rows closer together than the tolerance is the top of the lower one where a class `starts`,
    else the bottom of the upper one."""
    near = [r for r in rows if r[0] - tol <= y <= r[1] + tol]
    if near:
        top, bot, s, e = near[-1 if starts else 0]
        yy = min(max(y, top), bot)
        v = s + (yy - top) / (bot - top) * (e - s)
    else:  # in a break between rows: snap to the nearer boundary
        cands = [(abs(y - top), s) for top, _, s, _ in rows] + [
            (abs(y - bot), e) for _, bot, _, e in rows
        ]
        v = min(cands)[1]
    v = int(round(v / 15) * 15)
    return {"hour": v // 60, "minute": v % 60}


def break_beside(y, rows, starts, tol=8):
    """For an edge in the break between two rows that is not on the line of the row its class starts
    or ends with: the height of that line, and the end and start of the rows as minutes."""
    for (_, bot, _, end), (top, _, start, _) in zip(rows, rows[1:]):
        line = top if starts else bot
        if end < start and bot - tol <= y <= top + tol and abs(y - line) > tol:
            return line, end, start
    return None


def parse_title(src):
    parts = src.split(":")
    if len(parts) < 2 or any(parts[3:]):
        return None
    entry = {"name": parts[0], "kind": parts[1].split("/")}
    if len(parts) > 2 and parts[2]:
        cat, _, idx = parts[2].partition(".")
        if not (cat.isdigit() and idx.isdigit()):
            return None
        # category n has groups n.1 to n.n; the app takes categories up to 99
        if not 1 <= int(idx) <= int(cat) <= 99:
            return None
        entry["group"] = {"category": int(cat), "index": int(idx)}
    return entry


def joined_wraps(line_texts):
    """A bracket or "bei Bedarf" wrapped onto the next line, joined back into
    its line: the lines are read one by one below."""
    out = []
    for ln in line_texts:
        before = out[-1].rstrip() if out else ""
        joined = f"{before} {ln.lstrip()}"
        if before.count("[") > before.count("]") or any(
            m.start() < len(before) < m.end() for m in ON_DEMAND.finditer(joined)
        ):
            out[-1] = joined
        else:
            out.append(ln)
    return out


def joined_at_hyphen(name, rest):
    """A name and what follows it on the next line, and whether that surely is one name: of
    "Lastname Firstname" a break at a hyphen leaves a single word on one side only."""
    before, after = (
        len([w for w in part.split() if w[0].isupper()])
        for part in (name.split(",")[-1], rest.split(",")[0])
    )
    return f"{name[:-1]}-{rest}", rest[0].isupper() and (before == 1) != (after == 1)


def split_at_titles(line_texts, title):
    """The lines of each class in a box: one more line that starts with a title starts one more."""
    out, titles = [[]], 0
    for ln in line_texts:
        if title.match(re.sub(r"\[[^\]]*\]", " ", ln).lstrip()):
            titles += 1
            if titles > 1:
                out.append([])
        out[-1].append(ln)
    return out


def parse_box(line_texts, issues, where, prefixes=PREFIXES, kinds=KINDS, room=ROOM):
    """line_texts: text-layer lines of one class, top to bottom."""
    full = " ".join(line_texts)
    on_demand = bool(ON_DEMAND.search(full))
    brackets = [b.strip() for b in re.findall(r"\[([^\]]*)\]", full)]
    rooms = room.findall(full)
    if len(rooms) != 1:
        issues.append(f"{where}: expected exactly one room, found {rooms}: {full!r}")
    if UNREAD in full:
        issues.append(f"{where}: a sign could not be read ({UNREAD}); correct it by the image: {full!r}")
    dated = PRINTED_DATE.search(room.sub(" ", full))
    if dated:
        issues.append(
            f"{where}: cell prints dates, so not every week but type I with one entry "
            f"per date (instructions rule 9): {full!r}"
        )
    rtype, title, profs, above = "A", None, [], 0
    for i, ln in enumerate(line_texts):
        t = re.sub(r"\[[^\]]*\]", " ", ln)
        t = ON_DEMAND.sub(" ", t)
        t = room.sub(" ", t)
        toks = t.split()
        if title is None and i == 0 and toks and toks[0] in prefixes:
            rtype = toks.pop(0)
        if title is None and toks and ":" in toks[0]:
            title, above = toks.pop(0), len(profs)
            if profs:
                issues.append(
                    f"{where}: text {', '.join(profs)!r} above the title {title!r}: the start of its "
                    f"name wrapped onto the next line, or an unknown marker? {full!r}"
                )
            if title.endswith(":"):
                issues.append(f"{where}: title {title!r} ends with ':', the rest may stand on the next line: {full!r}")
        # what separates two instructors can be printed at the end of a line, too
        text = " ".join(toks).strip(" ,;")
        if text and len(profs) > above and BROKEN_OFF.search(profs[-1]):
            profs[-1], sure = joined_at_hyphen(profs[-1], text)
            if not sure:
                issues.append(
                    f"{where}: {profs[-1]!r} was joined at the hyphen at the end of a line; is it one "
                    f"whole name, spelled like that? {full!r}"
                )
        elif text:
            profs.append(text)
    if (
        title is None
        and rtype == "A"
        and profs
        and re.fullmatch(r"[A-Z]{1,3}\d?", profs[0].split()[0])
    ):
        issues.append(
            f"{where}: unknown leading marker {profs[0].split()[0]!r} (not in repeat-type enum?)"
        )
    # a placeholder may hold digits ("NN_12"); a cell that prints dates is reported above
    odd = [p for p in profs[above:] if re.search(r"[\d:]", re.sub(r"\bNN\w*", "", p))]
    if odd and not dated:
        issues.append(
            f"{where}: {odd!r} was read as instructor, but holds digits or a colon (a second title, a "
            f"wrapped group, a time or weeks?): {full!r}"
        )
    single = [p for p in profs[above:] if len(p.split()) == 1 and not PLACEHOLDER.match(p)]
    if single and len(profs) - above > 1 and not odd:
        issues.append(
            f"{where}: {single!r} was read as an instructor of its own, but can be the start or the rest of the "
            f"name on the line beside it: {full!r}"
        )
    if len(profs) > above and BROKEN_OFF.search(profs[-1]):
        issues.append(f"{where}: {profs[-1]!r} ends with a hyphen, but nothing follows it: {full!r}")
    if title is None:  # bracket-only cell
        own = [b for b in brackets if not PROGRAMME_SUFFIX.match(b)]
        if len(own) == 1:
            src = own[0]
            if brackets and brackets[0] != own[0]:
                issues.append(
                    f"{where}: INFO bracket-only cell; used own-programme bracket [{own[0]}] "
                    f"instead of first bracket [{brackets[0]}] (see instructions rule 8)"
                )
        elif brackets:
            src = brackets[0].split()[0]
            issues.append(
                f"{where}: bracket-only cell without exactly one own-programme bracket {brackets}; "
                f"took {src!r} from the first one - confirm with the user"
            )
        else:
            issues.append(f"{where}: no NAME:KIND title found: {full!r}")
            return None
    else:
        src = title
    entry = parse_title(src)
    if entry is None:
        issues.append(
            f"{where}: title {src!r} does not match NAME:KIND[:GROUP] "
            f"(group n.i with 1 <= i <= n <= 99)"
        )
        return None
    bad = [k for k in entry["kind"] if k not in kinds]
    if bad:
        issues.append(f"{where}: kind {bad} not allowed by the schema ({src!r})")
    return (
        rtype,
        entry,
        ", ".join(profs),
        (rooms[0] if rooms else ""),
        on_demand,
        brackets,
    )


def read_header(header):
    """Code, half and year of a timetable; None for what its header does not tell."""
    # "Winter 26/27", "Winter 2026/27", "Sommer 2027", "Wintersemester 2026/27"
    semester = re.search(r"(Winter|Sommer|Summer)(?:\s*[Ss]emester)?\s*(\d{4}|\d{2})(?!\d)", header)
    # the code is printed at the right end of the header, after "Fakultät <faculty>"
    code = re.search(r"Fakultät\s+\S+\s+([A-Z]\S*)\s*$", header)
    half = year = None
    if semester:
        half = "winter" if semester[1] == "Winter" else "summer"
        year = int(semester[2]) if len(semester[2]) == 4 else 2000 + int(semester[2])
    return code and code[1], half, year


def without_shared_edges(box, boxes, cells, words, is_title, img, issues):
    """The boxes one outline holds: its `cells`, if all its text is in one with a title. Those without
    any text are reported: a picture of a class, or blank space that the others enclose."""
    within = [b for b in boxes if area(b) < area(box) and holds(box, b)]
    own = [w for w in words if inside(w, box) and not any(inside(w, b) for b in within)]
    titles = [w for w in own if is_title(w["text"] or "")]
    parts = [c for c in cells if any(inside(t, c) for t in titles)]
    if len(parts) < 2 or not all(any(inside(w, p) for p in parts) for w in own):
        return [box]
    for cell in cells:
        if cell in parts or any(holds(cell, b) for b in within):
            continue
        x0, y0, x1, y1 = cell
        has_print = (img[y0 + 8 : y1 - 8, x0 + 8 : x1 - 8].max(axis=2) < 90).any()
        issues.append(
            f"box@x{x0},y{y0}: "
            + ("" if has_print else "INFO looks blank: ")
            + "no text in the text layer, but it shares its lines with classes; "
            "a class may be missing, check the image"
        )
    return parts


def texts_in(box, lines):
    """The text of a box, line by line as it is read."""
    found = [l for l in lines if inside(l, box)]
    if not found:
        return []
    way = direction(max(found, key=lambda l: len(l["text"])), found)
    order = {
        "right": lambda l: (l["y0"], l["x0"]),
        "up": lambda l: (l["x0"], -l["y1"]),
        "down": lambda l: (-l["x1"], l["y0"]),
    }
    found.sort(key=order[way])
    return joined_wraps([l["text"] for l in found])


def read_times(box, rows, touches, names, where, issues):
    """Start and end of the classes `names` from the edges of their box; `touches`: whether it shares some."""
    times = []
    for y, starts in ((box[1], True), (box[3] - BORDER, False)):
        # boxes that share an edge cover the break between them: the edge is no time there
        between = break_beside(y, rows, starts) if touches else None
        if between:
            y, *pause = between
            since, until = (f"{t // 60}:{t % 60:02d}" for t in pause)
            # on the 15-minute grid only a longer break holds a time of its own
            issues.append(
                f"{where}: {'INFO ' if pause[1] - pause[0] <= 15 else ''}"
                f"{'top' if starts else 'bottom'} edge in the break {since}-{until}, "
                f"read as {until if starts else since} ({names}); re-check edges"
            )
        times.append(edge_to_time(y, rows, starts))
    start, end = times
    dur = to_min(**end) - to_min(**start)
    if dur <= 0:
        issues.append(
            f"{where}: end {end['hour']}:{end['minute']:02d} is not after "
            f"start ({names}); the app refuses it - re-check edges"
        )
    elif dur not in (90, 195):
        issues.append(f"{where}: INFO unusual duration {dur} min ({names}); re-check edges")
    return start, end


def review_line(e):
    rp = e["repeat"]
    grp = f"{e['group']['category']}.{e['group']['index']}" if "group" in e else "-"
    return (
        f"{rp['type']:3} {rp['day'][:3]} {rp['startTime']['hour']:02}:{rp['startTime']['minute']:02}-"
        f"{rp['endTime']['hour']:02}:{rp['endTime']['minute']:02}  {e['name']}:{'/'.join(e['kind'])}:{grp}"
        f"  | {rp.get('professor', '')} | {rp.get('location', '')}"
        f"{' | onDemand' if e['onDemand'] else ''}{' | note: ' + e['note'] if 'note' in e else ''}"
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("--outdir", default=".")
    ap.add_argument(
        "--prefixes",
        help="comma-separated repeat markers (default: %s)" % ",".join(PREFIXES),
    )
    ap.add_argument(
        "--kinds",
        help="comma-separated allowed kinds (default from schema.json: %s)"
        % ",".join(KINDS),
    )
    ap.add_argument(
        "--room-regex", help="regex for room codes (default: %s)" % ROOM.pattern
    )
    ap.add_argument("--code", help="timetable code, if the header cannot be parsed")
    ap.add_argument(
        "--semester",
        help="e.g. winter2026 or summer2027, if the header cannot be parsed",
    )
    ap.add_argument(
        "--degree-program",
        help="name of the degree file without .degree (e.g. B-ABC), set on every entry",
    )
    args = ap.parse_args()
    # names and codes hold more than the console encoding of Windows does
    sys.stdout.reconfigure(encoding="utf-8")
    for tool in ("pdftotext", "pdftoppm"):
        if not shutil.which(tool):
            print(f"{tool} missing: install poppler-utils and run again")
            return 3
    semester = re.fullmatch(r"(winter|summer)(\d{4})", args.semester or "")
    if args.semester and not semester:
        print(f"--semester {args.semester!r}: write it like winter2026 or summer2027")
        return 1
    prefixes = tuple(args.prefixes.split(",")) if args.prefixes else PREFIXES
    kinds = tuple(args.kinds.split(",")) if args.kinds else KINDS
    room_re = re.compile(args.room_regex) if args.room_regex else ROOM
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    issues = []

    with tempfile.TemporaryDirectory() as tmp:
        png, img = render(args.pdf, tmp)
        boxes, solid, shared = find_boxes(img)
        lines = text_lines(args.pdf)
        if not boxes:
            print(
                "No outlined boxes found; the layout differs from the reference. Work by hand."
            )
            return 1

        # Header: code, half, year
        head = sorted(
            (l for l in lines if l["y1"] < min(b[1] for b in boxes)),
            key=lambda l: l["x0"],
        )
        header = " ".join(l["text"] for l in head)
        code, half, year = read_header(header)
        if semester:
            half, year = semester.group(1), int(semester.group(2))
        if not half:
            print(
                f"No Winter/Sommer semester in header {header!r}; read it from the image "
                f"and rerun with --semester (ask the user if it is not printed)."
            )
            return 1
        code = args.code or code
        if not code:
            print(
                f"Could not find the timetable code in header {header!r}; read it from the image "
                f"and rerun with --code (ask the user if it is not printed)."
            )
            return 1
        printed, code = code, FORBIDDEN_NAME.sub("-", code)
        if code != printed:
            issues.append(f"INFO code {printed!r} is written {code!r} in the file names")

        any_kind = "|".join(map(re.escape, kinds))
        class_title = re.compile(r"\S:(?:%s)\b" % any_kind)
        starts_class = re.compile(
            r"(?:(?:%s)\s+)?[^\s:]+:(?:%s)\b" % ("|".join(map(re.escape, prefixes)), any_kind)
        )
        ask_about_later_pages(later_pages(args.pdf), class_title, issues)

        words = [w for l in lines for w in l["words"]]
        # Classify boxes: time labels, day headers, subjects
        rows, days, subjects = [], [], []
        for b in boxes:
            txt = " ".join(l["text"] for l in lines if inside(l, b)).strip()
            tm = TIME_LABEL.match(txt)
            if tm:
                rows.append(
                    (b[1], b[3], to_min(*tm.group(1, 2)), to_min(*tm.group(3, 4)))
                )
            elif day_of(txt):
                days.append((b[0], b[2], day_of(txt)))
            elif len(TIME_RANGE.findall(txt)) > 1 and not TIME_RANGE.sub("", txt).replace("Uhr", "").strip():
                issues.append(
                    f"time rows merged into one box: {txt!r}; the times of the classes beside "
                    f"them are wrong, measure those rows by hand (instructions rule 3)"
                )
            else:
                subjects += without_shared_edges(
                    b, boxes + solid, shared.get(b, []), words, class_title.search, img, issues
                )
        rows.sort()
        dnames = [d for _, _, d in days]
        if len(rows) < 2 or len(days) < 5 or len(set(dnames)) != len(dnames):
            for i in issues:
                print(" -", i)
            print(
                f"Grid not recognised (day columns={dnames}, time rows={len(rows)}); "
                f"the layout differs from the reference. Work by hand; ask the user where unsure."
            )
            return 1
        if len(days) != 6:
            issues.append(f"INFO {len(days)} day columns found: {dnames}")

        def day_at(box):
            """The day of the one column that holds a box, or None."""
            found = [d for a, e, d in days if a - 10 <= box[0] and box[2] <= e + 10]
            return found[0] if len(found) == 1 else None

        grid = (
            min(a for a, _, _ in days),
            rows[0][0],
            max(e for _, e, _ in days),
            max(bot for _, bot, _, _ in rows),
        )
        # a solid box is a class unless it is a marker in an outlined box or the
        # ground behind some; a frame around the whole grid is no such box
        outlined = [b for b in subjects if day_at(b)]
        subjects += [
            s for s in solid
            if holds(grid, s) and not any(holds(b, s) or holds(s, b) for b in outlined)
        ]
        subjects.sort()
        found = [b for b in subjects if day_at(b)]
        lines = lines_by_box(lines, found, issues)
        for l in lines:
            if inside(l, grid) and not any(inside(l, b) for b in found):
                issues.append(
                    f"text {l['text']!r} at x{l['x0']:.0f},y{l['y0']:.0f} is in no "
                    f"detected box; a class may be missing, check the image"
                )

        r, g, bl = img[..., 0], img[..., 1], img[..., 2]
        red = (r > 200) & (g < 80) & (bl < 80)
        result = []
        for b in subjects:
            x0, y0, x1, y1 = b
            day, where = day_at(b), f"box@x{x0},y{y0}"
            if not day:
                issues.append(f"{where}: cannot assign to one day column")
                continue
            texts, where = texts_in(b, lines), f"{day} {where}"
            classes = split_at_titles(texts, starts_class)
            if len(classes) > 1:
                issues.append(
                    f"{where}: {len(classes)} titles in one box, drafted as one entry each with the times "
                    f"of the whole box; check the image: {' '.join(texts)!r}"
                )
            elif b in shared:
                issues.append(
                    f"{where}: lines divide it, but not into boxes with a title each; read as one box, "
                    f"check the image: {' '.join(texts)!r}"
                )
            parsed = [parse_box(c, issues, where, prefixes, kinds, room_re) for c in classes]
            parsed = [p for p in parsed if p]
            if not parsed:
                continue
            marked = [rtype for rtype, *_ in parsed if rtype != "A"]
            # repeat markers are red in the reference layout; skip if the outlines themselves are red
            has_red = red[y0 + 6 : y1 - 6, x0 + 6 : x1 - 6].sum() > 50
            if has_red != bool(marked):
                issues.append(
                    f"{where}: red pixels={has_red} but prefix={', '.join(marked) or 'A'}; check the image"
                )
            names = ", ".join(entry["name"] for _, entry, *_ in parsed)
            touches = any(b in parts for parts in shared.values())
            start, end = read_times(b, rows, touches, names, where, issues)
            for rtype, entry, prof, room, od, brackets in parsed:
                rep = {"type": rtype, "day": day}
                if prof:
                    rep["professor"] = prof
                if room:
                    rep["location"] = room
                rep["startTime"], rep["endTime"] = start, end
                item = {"repeat": rep, **entry, "onDemand": od}
                if args.degree_program:
                    item["degreeProgram"] = args.degree_program
                if brackets:
                    item["note"] = "; ".join(brackets)
                result.append(item)

        Image.open(png).save(outdir / f"{code}_page.png")

    result.sort(
        key=lambda e: (
            DAY_ORDER.index(e["repeat"]["day"]),
            to_min(**e["repeat"]["startTime"]),
        )
    )
    print(f"{code}, {half} {year}: {len(result)} subjects\n")
    for e in result:
        print(review_line(e))
    out = outdir / f"timetable_{code}_{half}{year}.timetable"
    out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nwrote {out}")
    real = [i for i in issues if not DECIDED.match(i)]
    if issues:
        print("\nISSUES:")
        for i in issues:
            print(" -", i)
    return 2 if real else 0


if __name__ == "__main__":
    sys.exit(main())
