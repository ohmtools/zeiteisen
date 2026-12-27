#!/usr/bin/env python3
"""Read the credit points (LP / ECTS) per module from a programme's study plan
("Studienplan", with the table "Studienverlaufsplan" and elective catalogues).
This is step 1b of the degree task.

Usage:
    python3 degree/parse_studyplan.py <studyplan.pdf> [--outdir DIR] [--major SLUG]

What it does (rules: instructions.md in this folder, step 1b):
  1. Reads word positions (pdftotext -bbox) and finds every table whose header
     line contains the words "SWS" and "LP"; the name column comes from a
     header cell like "Modulname" / "Modul / Teilmodul" / "Fach" (not "Modul
     Nr."), and "SWS" may be broken over two lines. A page with a table header
     or a "Summe" line that no table was read from is a COMPLETENESS issue, as
     is a page without text (a scan).
     A table that runs on to the next page without repeating its header keeps
     its columns there (INFO), until a header, footnote or section ends it.
     A sentence about SWS and LP between or below the rows is skipped, as is a
     caption that starts with a number or an identifier (`2 Module sind zu
     wählen`; INFO, an issue where it can be a row).
  2. Rebuilds rows: a module identifier (e.g. `1`, `15a`, `MOD2`, `MOD2/1`,
     `WPM 1`) left of the name, the name (wrapped lines joined, also in
     vertically centred cells), and the numbers under the SWS and LP headers.
     A row without LP is a group heading (e.g. `MOD2  Beispielgruppe` followed
     by `MOD2/1`, `MOD2/2`) up to the end of its table or semester, also one
     printed in the name column (INFO; an issue where its parts have another
     code or it can be the rest of the name above, as which it is then read).
     Parts that a row lists in its name cell (`15a Teil Theorie` in row `15`)
     are kept as modules without LP. A cell under LP that is no plain number
     (`24*`, `12+3`) leaves its module without LP (an issue), as does a row
     without numbers and parts, which can be a module. A row with LP whose
     identifier has no digit (`ABC`) is an issue: it can't be told from a
     label, so it is not in the working file.
  3. Tables whose header starts with "Sem", "FS", "Fachsemester" or the like
     are the semester plan: rows of one identifier in several semesters are
     summed (a module taught over two semesters). Where a header holds LP more
     than once (columns per semester), that is an issue, and a module with
     several numbers gets no LP. A second plan in the PDF (its semesters start
     anew below a header) is not added to the first; rows that can't be told to
     be of different semesters of one plan leave the module without LP (an
     issue). All other tables are catalogues (electives); an identifier
     repeated there is the same module and must carry the same LP. Different
     names under one identifier, in any two tables, are an issue: they can be
     two modules, and only the first is in the working file.
  4. Cross-checks every "Summe" line of the semester plan against the rows
     above it, up to the last "Summe" line or a header in between; right below
     another one it can be the sum of several semesters (a COMPLETENESS issue
     means a row was missed or misread).
  5. Prints every module with its LP, and ISSUES; writes
     <outdir>/plan_<major>.json: {"source", "modules": [{"id", "name", "lp",
     "sws", "rows", "parent", "parts", "slot"}]}. A working file, not a
     deliverable.

`slot` marks placeholder rows for an elective slot (names containing
"Wahlpflicht", "WPM", "FWPM", "WPF"): their LP belong to the slot, never to a
single catalogue module. `parent` / `parts` link parts (`15a`, `MOD2/1`) to
their whole module; a parent's `lp` is the sum of its parts when the plan
gives no own value ("derived": true).

Exit code 0 = no issues, 2 = issues need a decision, 1 = not recognised,
3 = poppler-utils missing.
Needs: poppler-utils.
"""

import argparse
import json
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path
from xml.etree import ElementTree as ET

NAME_HEADERS = ("Modulname", "Modulbezeichnung", "Lehrveranstaltung", "Fach", "Modul", "Bezeichnung")
ID_RE = re.compile(r"^[A-Za-z]{0,8}-?\d+[A-Za-z]?(?:[/.]\d+[A-Za-z]?)?$")
# "MOD2 Beispielgruppe", "WPM 1 Beispielgruppe": an identifier and a name in one cell
NAMED_ID_RE = re.compile(rf"((?:[a-z]?[A-Z]{{1,7}} )?{ID_RE.pattern[1:-1]}):? (.+)")
CODE_RE = re.compile(r"^[a-z]?[A-Z]{1,7}$")  # the letters of an identifier such as "WPM 1"
NUM_RE = re.compile(r"^\d+(?:[.,]\d+)?$")
SLOT_RE = re.compile(r"wahlpflicht|\b[a-z]{0,2}WP[MF]\b", re.IGNORECASE)
STOP_RE = re.compile(r"^(\d+\)|Fußnote|Lesehilfe|Legende)", re.IGNORECASE)
SECTION_RE = re.compile(r"^\d+(\.\d+)+$")
SUM_RE = re.compile(r"summen?(?![a-zäöüß])", re.IGNORECASE)  # not "Summer"
TOTAL_RE = re.compile(r"(?<!\w)((ins)?gesamt|gesamte[srnm]? studi\w+|\w*summen?)(?![a-zäöüß])|Σ", re.IGNORECASE)
# "LP*", "ECTS/LP", "Credits", not "Leistungsnachweis"
LP_HEADER_RE = re.compile(r"\W*(ECTS|LP|CP|Credits?|Leistungs(punkte)?)(?![^\W\d_])")
# "Beispiel-" / "und Musterkunde": the hyphen is part of the name, a space follows
JOIN_WORDS = ("und", "u.", "oder", "bzw.", "sowie", "&")
HEADER_JOINS = ("/", *JOIN_WORDS)
NUMBER_HEADER_RE = re.compile(r"(Nr|Nummer|ID)\b")  # "Modul Nr." heads the identifiers
# "Sem.", "Semester", "FS", "Fachsemester", "Studiensem.", "1. Sem."
SEMESTER_RE = re.compile(r"FS|\w*sem(\.|ester)?", re.IGNORECASE)
DASHES = ("-", "--", "–")
FORBIDDEN_NAME = re.compile(r'[<>:"/\\|?*\x00-\x1f\x7f]+')  # what no file name may hold on Windows
COL_TOL = 16  # points: max distance of a number from its header column centre


def plain(text):
    """Text as it reads: umlauts and ligatures that a PDF writes in parts or as one sign, and hyphens that
    only look like "-". A soft hyphen counts as printed: one that isn't is not in the PDF."""
    text = re.sub("[\ufb00-\ufb06]", lambda m: unicodedata.normalize("NFKC", m[0]), text)
    return re.sub("[\u00ad\u2010\u2011]", "-", unicodedata.normalize("NFC", text))


UNREAD = "\ufffd"  # a sign of which the PDF does not tell what it stands for


def xml_of(text):
    """What pdftotext writes as XML. It leaves in signs without a meaning, which no XML may hold."""
    return ET.fromstring(re.sub("[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]", UNREAD, re.sub(r'xmlns="[^"]+"', "", text)))


def ask_about_signs(names, issues):
    """Ask about names of which a sign could not be read, such as a ligature."""
    found = [n for n in names if n and UNREAD in n]
    if found:
        issues.append(f"a sign could not be read ({UNREAD}): {found}; look at the page and correct it")


def words_by_page(pdf):
    """Every page's number and its words: text, left and right edge, top and height."""
    xml = subprocess.run(
        ["pdftotext", "-enc", "UTF-8", "-bbox", str(pdf), "-"],
        capture_output=True, encoding="utf-8", check=True,
    ).stdout
    for n, page in enumerate(xml_of(xml).iter("page"), 1):
        ws = []
        for w in page.iter("word"):
            if not (w.text or "").strip(UNREAD):
                continue  # a bullet
            x0, y0, x1, y1 = (float(w.get(k)) for k in ("xMin", "yMin", "xMax", "yMax"))
            ws.append({"t": plain(w.text), "x0": x0, "x1": x1, "y": y0, "h": y1 - y0})
        yield n, ws


def without_text(pages):
    """The issue about pages without any word, or None."""
    return pages and (
        f"COMPLETENESS p.{', '.join(map(str, pages))}: no text on the page (a scan?), so nothing of it was read; "
        "look at it and add what it holds by hand"
    )


def is_rotated(w):
    """Whether a word is a label such as a vertical "1. Semester"."""
    return w["h"] > 2.2 * max(w["x1"] - w["x0"], 1) and w["h"] > 14


def lines_of(ws):
    lines = []
    for w in sorted(ws, key=lambda w: (w["y"], w["x0"])):
        if lines and abs(lines[-1][0]["y"] - w["y"]) <= 2.5:
            lines[-1].append(w)
        else:
            lines.append([w])
    return [sorted(l, key=lambda w: w["x0"]) for l in lines]


def centre(w):
    return (w["x0"] + w["x1"]) / 2


def apart(a, b):
    """Whether two neighbouring words stand further apart than in running text."""
    return b["x0"] - a["x1"] > 0.6 * b["h"]


def cells_of(words):
    """The words of one line, divided at its column gaps."""
    cells = []
    for w in words:
        if cells and not apart(cells[-1][-1], w):
            cells[-1].append(w)
        else:
            cells.append([w])
    return cells


def text_of(words):
    return " ".join(w["t"] for w in words)


def is_text(words):
    """Whether words of one line are running text: no column gap between them."""
    return len(cells_of(words)) < 2


def is_sentence(line):
    """Whether a line with the words SWS and LP is a sentence (a reading aid or a
    caption: "Modul 6 hat 4 SWS und 5 LP"), no header and no "Summe 24 SWS 30 LP"."""
    texts = [w["t"] for w in line]
    total = any(SUM_RE.match(a) and b[:1].isdigit() for a, b in zip(texts, texts[1:]))
    return {"SWS", "LP"} <= set(texts) and is_text(line) and not total


def lp_text(v):
    """An LP value for a message; `?` when none could be read."""
    return "?" if v is None else f"{v:g}"


def is_part(ident, key):
    """Whether `ident` is a part of `key` by its name: `15a`, `MOD2/1`, `1.1`."""
    return re.fullmatch(re.escape(key) + r"([a-z]|[/.]\d+[A-Za-z]?)", ident)


def parse_number(t):
    if not NUM_RE.match(t):
        return None
    v = float(t.replace(",", "."))
    return int(v) if v.is_integer() else v


def name_header(line):
    """The first and last word that head the name column ("Modul / Teilmodul"), or None."""
    terms = []
    for cell in cells_of(line):
        for i, w in enumerate(cell):
            if i and (
                NUMBER_HEADER_RE.match(w["t"]) or w["t"] in HEADER_JOINS or cell[i - 1]["t"] in HEADER_JOINS
            ):
                terms[-1].append(w)
            else:
                terms.append([w])
    best = None
    for term in terms:
        if NUMBER_HEADER_RE.match(term[-1]["t"]):
            continue
        parts = re.split(r"[/ ]+", text_of(term))
        rank = next((i for i, h in enumerate(NAME_HEADERS) if h in parts), None)
        # "Modul" of the numbers can stand left of "Modul/Teilmodul"
        if rank is not None and (best is None or (rank, -len(parts)) < best[0]):
            best = (rank, -len(parts)), term
    return best and (best[1][0], best[1][-1])


def with_broken(line, below):
    """A line whose words that go on in the next line ("SW" / "S") are joined, if that makes a header."""
    if not below or below[0]["y"] - line[0]["y"] > 1.5 * line[0]["h"]:
        return line
    joined = []
    for w in line:
        rest = next((b["t"] for b in below if b["x0"] < w["x1"] and b["x1"] > w["x0"]), "")
        whole = w["t"].rstrip("-") + rest
        joined.append({**w, "t": whole} if rest and whole in ("SWS", *NAME_HEADERS) else w)
    return joined


def is_unread_header(line):
    """Whether a line that `header_of` does not know looks like the header of a table with LP."""
    texts = [w["t"] for w in line]
    return (
        not is_text(line) and not is_sentence(line) and not TOTAL_RE.search(text_of(line))
        and any(LP_HEADER_RE.match(t) for t in texts) and ("SWS" in texts or name_header(line) is not None)
        and not any(NUM_RE.match(t) or t.startswith("Semesterwochenstunde") for t in texts)
    )


def heads_names(line):
    """Whether a line heads a column of names, whatever its other columns are; they can be printed upright."""
    return (
        not is_text(line) and name_header(line) is not None and not TOTAL_RE.search(text_of(line))
        and not any(NUM_RE.match(w["t"]) for w in line)
    )


def is_row_with_numbers(line):
    """Whether a line is an identifier, a name and two numbers or more, in columns of their own."""
    first, *others = map(text_of, cells_of(line))
    numbers = [parse_number(t) is not None for t in others]
    return (ID_RE.match(first) and numbers.count(True) > 1 and not numbers[0]) or (
        NAMED_ID_RE.fullmatch(first) and numbers.count(True) > 1
    )


def is_unread_total(line):
    """Whether a line outside every table that was read is a "Summe" line with its numbers."""
    return TOTAL_RE.search(text_of(line)) and any(NUM_RE.match(text_of(c)) for c in cells_of(line)[1:])


def header_of(line):
    texts = [w["t"] for w in line]
    if "SWS" not in texts or "LP" not in texts or is_sentence(line):
        return None
    name = name_header(line)
    if name is None:
        return None
    name, name_end = name
    # the next column starts at a gap, or at one of the numbers' headers
    right = [w["x0"] for v, w in zip(line, line[1:])
             if w["x0"] > name_end["x0"] and (apart(v, w) or w["t"] in ("SWS", "LP"))]
    lp = next(w for w in line if w["t"] == "LP")
    # a number starting left of `sem_x1` is the semester, never an identifier
    semester = next((w for w in cells_of(line)[0] if w["x0"] < name["x0"] and SEMESTER_RE.fullmatch(w["t"])), None)
    sem_x1 = min([semester["x1"], *(w["x0"] for w in line if w["x0"] > semester["x0"])]) if semester else 0
    id_column = any(sem_x1 <= w["x0"] < name["x0"] for w in line)
    return {
        "sws": centre(next(w for w in line if w["t"] == "SWS")),
        "lp": centre(lp),
        # where the column after it starts at the latest
        "lp_end": min((w["x0"] for w in line if w["x0"] > lp["x1"]), default=10_000) - 2,
        # a pair of columns per semester ("SWS LP SWS LP"): the LP columns after the first
        "more_lp": [centre(w) for w in line if w["t"] == "LP"][1:],
        "name_x0": name["x0"],
        "name_x1": min(right) if right else 10_000,
        "timeline": semester is not None or texts[0].lower().startswith("sem"),
        "sem_x1": sem_x1,
        "id_column": id_column,
        # where the names of its rows start, corrected by every row read; None
        # as long as the identifiers may stand there
        "left": name["x0"] if id_column else None,
        "y": line[0]["y"],
    }


def name_length(line, hd):
    """How many words of a line stand left of the columns after the name. A cell that only reaches
    below the next header ("4 SU, Ü" below "SWS") is no part of the name before it."""
    at, before = 0, False
    for cell in cells_of(line):
        if before and cell[-1]["x1"] > hd["name_x1"] - 2:
            return at
        at += sum(w["x0"] < hd["name_x1"] - 2 for w in cell)
        before = before or cell[0]["x0"] >= hd["name_x0"] - 12
    return at


def nearest(words, col):
    """The word below the header with its centre at `col`, or None."""
    best = min(words, key=lambda w: abs(centre(w) - col), default=None)
    return best if best and abs(centre(best) - col) <= COL_TOL else None


def parse_row(line, hd):
    """The word of the identifier, the words of the name and the numbers under SWS and the first LP;
    None for what the line does not have."""
    ident, label, rest = None, None, []
    name_x1 = max((w["x0"] for w in line[:name_length(line, hd)]), default=-1)

    def in_number_column(w):
        return min(abs(centre(w) - hd["sws"]), abs(centre(w) - hd["lp"])) <= COL_TOL

    for w in line:
        if in_number_column(w):
            rest.append(w)
            continue
        if w["x0"] < hd["sem_x1"]:
            continue
        if ident is None and not rest and ID_RE.match(w["t"]) and w["x0"] < hd["name_x0"] + 12:
            ident = w  # keep the rightmost leading identifier (Modul / Modul-ID columns)
            if label and CODE_RE.match(label["t"]) and w["t"][0].isdigit() and not apart(label, w):
                ident = {**w, "t": f"{label['t']} {w['t']}"}  # "WPM 1" is not module 1
            continue
        if ident is not None and not rest and ID_RE.match(w["t"]) and w["x1"] < hd["name_x0"] - 2:
            ident = w
            continue
        if ident is None and not rest and w["x1"] < hd["name_x0"] - 14:
            label = w
            continue  # label in a leading column (e.g. a semester number), not part of the row
        rest.append(w)
    name = [
        w for w in rest
        if w["x0"] >= hd["name_x0"] - 12 and w["x0"] <= name_x1
        and not (parse_number(w["t"]) is not None and in_number_column(w))
    ]
    nums = [w for w in rest if w not in name and parse_number(w["t"]) is not None]
    dash = [w for w in rest if w not in name and w["t"] in DASHES]

    sws, lp = nearest(nums + dash, hd["sws"]), nearest(nums + dash, hd["lp"])
    if sws and sws is lp:  # one number claimed by both columns
        if abs(centre(sws) - hd["sws"]) < abs(centre(lp) - hd["lp"]):
            lp = None
        else:
            sws = None
    return ident, name, sws and parse_number(sws["t"]), lp and parse_number(lp["t"])


def all_lp(line, lp, hd):
    """The numbers of a row under every LP column of its table; `lp`: the one under the first."""
    nums = [w for w in line[name_length(line, hd):] if parse_number(w["t"]) is not None]
    more = [nearest(nums, col) for col in hd["more_lp"]]
    return ([] if lp is None else [lp]) + [parse_number(w["t"]) for w in more if w]


def unreadable_lp(line, hd):
    """The text of a cell under an LP header that is neither one number nor a dash ("24*", "12+3")."""
    cells = cells_of(line[name_length(line, hd):])
    for col in (hd["lp"], *hd["more_lp"]):
        for cell in cells:
            text = text_of(cell)
            mid = (cell[0]["x0"] + cell[-1]["x1"]) / 2
            near = min(abs(centre(cell[0]) - col), abs(mid - col))
            if (
                near <= COL_TOL and near < abs(mid - hd["sws"]) and cell[0]["x0"] < hd["lp_end"] - (hd["lp"] - col)
                and (parse_number(cell[0]["t"]) is None or re.search(r"\d [-–+/] ?\d", text))
                and text not in DASHES
            ):
                return text
    return None


def is_total(line, hd):
    """Whether this is a "Summe" line, not a module with that word in its name."""
    i = next((i for i, w in enumerate(line) if SUM_RE.match(w["t"])), None)
    if i is None:
        return False
    ident, name = parse_row(line[:i], hd)[:2]
    return not (ident and name)


def is_cell(line, hd):
    """Whether the number under the LP header is a table cell, not part of a sentence."""
    i = min(range(len(line)), key=lambda i: abs(centre(line[i]) - hd["lp"]))
    return i == 0 or apart(line[i - 1], line[i])


def is_title(line, ident, name, hd):
    """Whether a row could be a chapter title ("3 Beispielmodule"): a plain number
    and running text that neither starts where the names do nor fills other columns."""
    if not ident["t"].isdigit():
        return False
    text = line[line.index(ident) + 1:]
    # any later word of a title can happen to stand where the names start
    if name and name[0] is text[0] and hd["left"] is not None and abs(name[0]["x0"] - hd["left"]) < 3:
        return False
    return is_text(text)


def caption_kind(line, ident, no_numbers, hd):
    """What a line with an identifier is instead of a row: "number" (nothing else on it: a page
    number), "caption" ("2 Module der Gruppe B sind zu wählen", running text that does not start
    where the names do), "open" (running text that can be a caption or a row without LP), or None."""
    i = next(i for i, w in enumerate(line) if w["x0"] == ident["x0"])
    start, after = i - (" " in ident["t"]), line[i + 1:]
    before = start > 0 and line[start - 1]["x0"] >= hd["sem_x1"] and not ID_RE.match(line[start - 1]["t"])
    if not after and not before:
        return "number" if ident["t"].isdigit() else None
    # a number at its end is the LP of a row whose name fills its column
    if not is_text(line[start - before:]) or not no_numbers and parse_number(line[-1]["t"]) is not None:
        return None
    outside = hd["id_column"] and after and abs(after[0]["x0"] - hd["left"]) >= 3
    plain = before or ident["t"].isdigit()
    if plain and outside:
        return "caption"
    return "open" if plain or outside or not hd["id_column"] else None


def join_name(name, text):
    """A name and its next line. A hyphen between two small letters divides a word; it stays in
    "Beispiel-" / "Fach" and "ABC-" / "gestützt". After a space it is a dash."""
    if re.search(r"\S-$", name) and text.split()[0].lower() not in JOIN_WORDS:
        return (name[:-1] if name[-2].islower() and text[0].islower() else name) + text
    return f"{name} {text}".strip()


def same_name(name):
    """A name without what a line break or the capitals of another table change, for comparing."""
    return re.sub(r"[\s\-–]+", "", name).casefold()


def lines_above(part):
    """How many name lines above each row of `part` (by its index) are its own. `part` holds the
    rows of a stretch of a table and their wrapped name lines from top to bottom. A line belongs
    to the row above it, unless the cells are centred vertically: such a row has as many name
    lines above its identifier as below, at the same distances and after a wider gap."""
    at = [i for i, e in enumerate(part) if "id" in e]
    above, free = {}, 0  # free: first line no row has yet
    for n, i in enumerate(at):
        y = part[i]["y"]
        below = (at[n + 1] if n + 1 < len(at) else len(part)) - i - 1
        k = 0
        for j in range(1, min(i - free, below) + 1):
            up, down = y - part[i - j]["y"], part[i + j]["y"] - y
            if j == 1:
                first, step = up, up if part[i]["name"] else 2 * up
            heading = NAMED_ID_RE.fullmatch(part[i - j]["name"])
            if (
                abs(up - down) > 1.5 or abs(up - first - (j - 1) * step) > 1.5
                or heading and is_part(part[i]["id"], heading[1])
            ):
                break
            if i > j:
                alone = part[i - j]["y"] - part[i - j - 1]["y"] > step + 1
            else:  # nothing above to compare with: what follows below must be no line of a cell
                alone = i + j + 1 == len(part) or part[i + j + 1]["y"] - part[i + j]["y"] > step - 1
            if alone:
                k = j
                break
        above[i], free = k, i + k + 1
    return above


def line_gap(part, i):
    """How far line `i` of `part` stands below the last text of a name above it."""
    return part[i]["y"] - next((e["y"] for e in reversed(part[:i]) if e["name"]), -1e9)


def least_gaps(parts):
    """The smallest distances in this plan: between two lines of a name, between two rows."""
    lines, rows = [], []
    for part in parts:
        starts = {n - k for n, k in lines_above(part).items()}
        for i in range(1, len(part)):
            if i in starts:
                rows.append(line_gap(part, i))
            elif "id" not in part[i]:
                lines.append(line_gap(part, i))
    return min(lines, default=0), min(rows, default=0)


def name_headings(part, wrap, row_gap):
    """The lines of `part` in the name column that can be no rest of a name, but a group heading
    ("MOD2 Beispielgruppe" below row 1) or a caption: they stand as far from the line above as the
    next row does (`wrap`, `row_gap`: see least_gaps). Returns (index, identifier, name, kind):
    "own" for a heading with its part (`MOD2/1`) below, "foreign" for one with a part of another
    module, "open" for what can be the rest of a name too."""
    above, found = lines_above(part), []
    starts = {n - k: part[n]["id"] for n, k in above.items()}
    below, first = "", None  # the next row's identifier and first line
    for i in reversed(range(len(part))):
        if i in starts:
            below, first = starts[i], i
        e, row = part[i], next((part[n] for n in reversed(above) if n < i), None)
        if "id" in e or any(n - k <= i < n for n, k in above.items()):
            continue
        m = NAMED_ID_RE.fullmatch(e["name"])
        key, name = m.groups() if m else ("", "")
        if row and key and is_part(key, row["id"]):
            continue  # a part listed in its module's name cell
        up = line_gap(part, i)
        even = up >= (line_gap(part, first) if first else row_gap) - 1.5
        sub = re.search("[/.]", below)
        own = key and is_part(below, key)
        kind = None
        if own and even:
            kind = "own"
        elif key[:1].isalpha() and sub and even and "/" not in key and (
            up > wrap + 1.5 and below.split(sub[0])[0] != row["id"].split(sub[0])[0]
            if row else not e["carried"]
        ):
            kind = "foreign"
        elif row and (own or up < 20 or sub) and (
            own or even and (key or up > wrap + 1.5 or up > 1.4 * e["h"] and SLOT_RE.search(e["name"]))
        ):
            kind = "open"
        if kind in ("own", "foreign"):
            below, first = key, i
        if kind:
            found.append((i, key, name, kind))
    return found[::-1]


def mark_plans(rows):
    """Give every row of the semester plan its semester (`sem`; None when not readable), the plan
    it stands in and the run of rising semesters within it. A plan starts anew where a semester
    comes again below a header of its own: after a higher one, or after its own "Summe" line."""
    plan = run = 0
    last = None
    for r in rows:
        printed = set(r["block"]["semesters"])
        if r["sem"] is None and len(printed) == 1:
            r["sem"] = min(printed)  # one cell for the whole semester
        if in_plan(r) and r["sem"] is not None:
            if last and r["sem"] <= last["sem"]:
                block, above, falls = r["block"], last["block"], r["sem"] < last["sem"]
                own_header = block["table"] is not above["table"]
                if own_header and (falls or block["sums"] != above["sums"]):
                    plan += 1
                elif falls:
                    run += 1
            last = r
        r["plan"], r["run"] = plan, run


def plan_totals(rows):
    """The LP of one module in every semester plan that lists it, or None where it is open whether
    its rows add up: only those of different semesters of one plan do."""
    if len(rows) == 1:
        return [rows[0]["lp"] or 0]
    plans = {}
    for r in rows:
        plans.setdefault(r["plan"], []).append(r)
    for same in plans.values():
        if len({r["sem"] for r in same} - {None}) < len(same) or len({r["run"] for r in same}) > 1:
            return None
    totals = [sum(r["lp"] or 0 for r in same) for same in plans.values()]
    return totals if len(set(totals)) == 1 and all(r["sem"] is not None for r in rows) else None


def join_wrapped(part):
    """Add the wrapped name lines of a stretch of a table to its rows. Name lines that list the
    row's parts ("15a Teil Theorie" in row 15) go to its `parts`, not into its name."""
    above = lines_above(part)
    at = list(above)
    for n, i in enumerate(at):
        row = part[i]
        # [1-9]: "4.0 Muster" in row 4 is its name
        listed = re.compile(re.escape(row["id"]) + r"([a-z]|[/.][1-9]\d*[a-z]?)(?= )")
        names, y = [["", ""]], row["y"]
        end = at[n + 1] - above[at[n + 1]] if n + 1 < len(at) else len(part)
        for e in part[i - above[i]:end]:
            text = e["name"]
            m = listed.match(text)
            if m and (names[0][1] or e is not row):
                names.append([m.group(), text[m.end() + 1:]])
            elif text and e["y"] - y < 20:
                names[-1][1] = join_name(names[-1][1], text)
            else:
                continue
            y = max(y, e["y"])
        row["name"], row["parts"] = names[0][1], names[1:]


def rows_of(parts):
    """The rows in all stretches of the tables, less those read as something else since."""
    return [e for part in parts for e in part if "id" in e and not e.get("skip")]


def in_plan(row):
    """Whether a row stands in a semester plan, not in a catalogue."""
    return row["block"]["table"]["timeline"]


def has_numbers(row):
    """Whether a row has SWS or LP, also where it stays open which LP are its module's."""
    return any(row[key] is not None for key in ("sws", "lp", "several", "unread"))


class Reader:
    """Reads the lines of a study plan from top to bottom.

    `parts` holds the stretches of its tables, each a list of rows (with "id") and of the lines in the
    name column between them; `issues` what it asks. A row's "block" is the table or semester it stands in:
    {"table": see header_of, "cut": whether it starts with the header repeated on a new page,
    "sums": how many "Summe" lines stand above it, "semesters": the numbers of semesters printed in it}."""

    def __init__(self):
        self.parts, self.issues = [[]], []
        self.tables = self.sums = self.checked = 0
        self.table = self.block = None  # those that the next line stands in
        self.carried = False  # whether the table runs on from the page before, until its first row is read
        self.ended = None  # the last table and the line that ended it
        self.starts = [0]  # the rows a "Summe" line can count from
        self.summed = []  # those of every "Summe" line of the semester plan with rows above it
        self.repeats_in = None  # the last table asked about because it lists a module twice
        self.sentence_x0 = None  # where a sentence that may go on starts
        self.unread_head = None  # a line that heads names, but is no header that was read
        self.asked_page = None  # the last page with an issue about a table that was not read

    def read_page(self, page, words):
        # a table still open keeps its columns until a header, footnote or section ends it
        self.page, self.carried = page, self.table is not None
        if not words:
            self.issues.append(without_text([page]))
        self.unread_head = None
        self.parts.append([])
        lines = lines_of(w for w in words if not is_rotated(w))
        for line, below in zip(lines, [*lines[1:], None]):
            header = header_of(with_broken(line, below))
            if header:
                self.start_table(header)
            else:
                self.read_line(line, text_of(line))

    def start_table(self, header):
        rows = rows_of(self.parts)
        while rows and rows[-1]["title"] and rows[-1]["page"] == self.page:
            rows.pop()["skip"] = True  # above a header it was the title of the next table
        last = rows[-1] if rows else None
        same_kind = last is not None and in_plan(last) == header["timeline"]
        # Below rows without a Summe: their semester goes on or a new plan starts
        self.starts = [*self.starts, len(rows)] if same_kind and header["timeline"] else [len(rows)]
        self.table, self.ended, self.carried, self.sentence_x0 = header, None, False, None
        self.unread_head = None
        self.tables += 1
        self.start_block(cut=same_kind and last["block"] is self.block and last["page"] == self.page - 1)
        if header["more_lp"]:
            self.issues.append(
                f"p.{self.page}: the table's header holds LP {len(header['more_lp']) + 1} times: a pair of columns "
                f"per semester, or variants of the plan? A module has its LP here only where one of the "
                f"columns has a number, and no 'Summe' line is checked; read the page"
            )

    def start_block(self, cut):
        self.block = {"table": self.table, "cut": cut, "sums": self.sums, "semesters": []}
        self.parts.append([])

    def read_line(self, line, text):
        # the lines right below a header are its own
        own = self.table and not self.carried and line[0]["y"] - self.table["y"] < 4 * line[0]["h"]
        if not own and heads_names(line):
            self.unread_head = text
        if self.unread_head and is_row_with_numbers(line) and not (self.table and parse_row(line, self.table)[3]):
            self.ask_about_table(self.unread_head)
        if not own and is_unread_header(line):
            self.ask_about_table(text)
            self.table = self.ended = None  # the columns of a table above do not hold for this one
            self.parts.append([])
        elif self.table:
            self.read_line_of_table(line, text)
        elif is_unread_total(line):
            self.ask_about_table(text)
        elif (
            self.asked_page != self.page and self.ended and not is_text(line)
            and all(v not in (None, []) for v in parse_row(line, self.ended[0]))
        ):
            self.issues.append(
                f"COMPLETENESS p.{self.page}: {text!r} looks like a row, but "
                f"{self.ended[1]!r} above it was read as the end of the table; read the page"
            )
            self.ended = None

    def ask_about_table(self, text):
        if self.asked_page != self.page:
            self.issues.append(
                f"COMPLETENESS p.{self.page}: {text!r} looks like part of a table that was not read, or not to its "
                f"end; read the page and add its modules by hand"
            )
            self.asked_page = self.page

    def read_line_of_table(self, line, text):
        hd, part, first = self.table, self.parts[-1], line[0]
        sem = re.fullmatch(r"(\d{1,2})\.?", first["t"]) if first["x0"] < hd["sem_x1"] else None
        sem = int(sem[1]) if sem else None
        if sem is not None:
            self.block["semesters"].append(sem)
        ident, name, sws, lp = parse_row(line, hd)
        lps, unread = all_lp(line, lp, hd), unreadable_lp(line, hd)
        lp = lps[0] if len(lps) == 1 and not unread else None
        no_numbers = sws is None and not lps and not unread
        total, sentence = is_total(line, hd), is_sentence(line)
        wrapped = {"name": text_of(line[:name_length(line, hd)]), "sws": sws, "page": self.page,
                   "carried": self.carried, "cut": self.block["cut"], "x0": first["x0"], "y": first["y"], "h": first["h"]}

        def starts_at(x0):
            return x0 is not None and abs(first["x0"] - x0) < 3

        # A line that starts where the names do is a wrapped name, also with a
        # number in front ("Beispiel" / "4.0 Muster"): no section, no identifier
        if starts_at(hd["left"]) and no_numbers and not total and not sentence:
            part.append(wrapped)
        elif (
            SECTION_RE.match(first["t"]) and no_numbers and not hd["id_column"] and part
            and starts_at(part[-1]["x0"]) and first["y"] - part[-1]["y"] < 1.4 * first["h"]
        ):
            part.append(wrapped)  # the same where the identifiers stand with the names
        # "2.1 Physik 4 5" is a row whose ID looks like a section number:
        # a section heading carries no SWS or LP
        elif STOP_RE.match(first["t"]) or SECTION_RE.match(first["t"]) and len(line) > 1 and no_numbers:
            self.table, self.ended = None, (hd, text)
            self.parts.append([])
        # A sentence can stand below the table or between two rows: the table
        # goes on, but the sentence's next lines are no rows of it
        elif sentence or starts_at(self.sentence_x0) and is_text(line):
            self.sentence_x0 = first["x0"]
            self.parts.append([])
        else:
            self.sentence_x0 = None
            if total:
                self.read_total(lp)
            elif ident:
                self.read_row(line, ident, name, no_numbers, {
                    **wrapped, "id": ident["t"], "name": text_of(name), "lp": lp, "unread": unread,
                    "several": lps if len(lps) > 1 else None, "sem": sem, "block": self.block, "line": text,
                })
            elif lp is not None:
                if name and is_cell(line, hd) and not TOTAL_RE.search(text):
                    self.issues.append(
                        f"p.{self.page}: a row with {lp:g} LP has no identifier with a digit: "
                        f"{wrapped['name']!r}; read the page and add it by hand"
                    )
            # wrapped name: text in the name column only, or from its start on
            elif name and not (sws is not None and TOTAL_RE.search(text)) and (
                len(name) == len(line) or starts_at(hd["name_x0"])
                or (unread or sws is not None) and starts_at(hd["left"])
            ):
                part.append(wrapped)
                if unread:
                    self.issues.append(
                        f"p.{self.page}: {wrapped['name']!r} was read as the rest of the name above, but has "
                        f"{unread!r} under LP and can be a module without an identifier; read the page"
                    )

    def read_total(self, lp):
        rows = rows_of(self.parts)
        if lp is not None and self.table["timeline"] and not self.table["more_lp"]:
            # below another "Summe" line it can be the sum of several semesters, never that of the last one again:
            # then the rows of a semester were missed
            several = [] if self.starts[0] < len(rows) else [s for starts in self.summed[:-1] for s in starts]
            sums = [sum(r["lp"] or 0 for r in rows[s:] if in_plan(r)) for s in [*self.starts, *several]]
            got = min(sums, key=lambda v: abs(v - lp))
            if abs(got - lp) > 1e-9:
                self.issues.append(
                    f"COMPLETENESS p.{self.page}: rows above a 'Summe' line add up to "
                    f"{got:g} LP, the plan says {lp:g}; a row was missed or misread"
                )
            self.checked += 1
        elif lp is not None and not self.table["timeline"] and self.repeats_in is not self.table:
            ids = [r["id"] for r in rows if r["block"]["table"] is self.table and has_numbers(r)]
            twice = sorted({i for i in ids if ids.count(i) > 1})
            if twice:
                self.repeats_in = self.table
                self.issues.append(
                    f"p.{self.page}: a table with a 'Summe' line was read as a catalogue, but lists {', '.join(twice)} "
                    f"more than once; if it is a semester plan, add up the LP of its semesters by hand"
                )
        if self.table["timeline"] and self.starts[0] < len(rows):
            self.summed.append(self.starts)
        self.sums += 1
        self.starts = [len(rows)]
        self.start_block(cut=False)

    def read_row(self, line, ident, name, no_numbers, row):
        row["title"] = no_numbers and is_title(line, ident, name, self.table)
        row["caption"] = caption_kind(line, ident, no_numbers, self.table)
        if row["caption"]:
            row["sws"] = row["lp"] = None
            row["name"] = text_of(w for w in line if w["x0"] > ident["x0"])
        elif name and not row["title"]:
            self.table["left"] = name[0]["x0"]
        self.parts[-1].append(row)
        if self.carried:
            self.issues.append(
                f"INFO p.{self.page}: a table runs on from the page before without its "
                f"header; its rows are read with that table's columns, spot-check them"
            )
            self.carried = False


def ask_about_names_over_pages(parts, issues):
    """Ask about lines in the name column above the first row of a page that the table runs on to: they can
    be the rest of the last name before. What stands there on several pages is the header's or the page's."""
    leading = []
    for part in parts:
        above = lines_above(part)
        first = next((i - k for i, k in above.items()), len(part))
        leading += part[:first]
    texts = [e["name"] for e in leading]
    for e in leading:
        # no date or number of the page's head
        if (e["carried"] or e["cut"]) and texts.count(e["name"]) == 1 and re.search(r"[^\W\d_]", e["name"]):
            issues.append(
                f"p.{e['page']}: {e['name']!r} stands above the first row of the page and was left out, but can be "
                "the rest of the last name on the page before; read both pages"
            )


def read_names(parts, issues):
    """Join the names that are wrapped, and make rows of the group headings among them."""
    gaps = least_gaps(parts)
    ask_about_names_over_pages(parts, issues)
    for part in parts:
        for i, key, name, kind in name_headings(part, *gaps):
            line = part[i]
            seen = f"p.{line['page']}: {line['name']!r} in the name column was read as "
            if kind == "open":
                issues.append(
                    f"{seen}the rest of the name above, but can be a group heading or a caption; read the page"
                )
                continue
            below = next(e for e in part[i:] if "id" in e)
            part[i] = {**below, "id": key, "name": name, "sws": None, "lp": None, "several": None, "unread": None,
                       "y": line["y"], "caption": None}
            if kind == "own":
                issues.append(f"INFO {seen}a group heading")
            else:
                issues.append(f"{seen}the group heading of {below['id']}, but can be a caption; read the page")
        join_wrapped(part)
        centred = {j for i, k in lines_above(part).items() for j in range(i - k, i + k + 1)}
        for i, e in enumerate(part):
            if "id" not in e and e["sws"] is not None and i not in centred:
                issues.append(
                    f"p.{e['page']}: {e['name']!r} was read as the rest of the name above, but has hours of its own "
                    f"and can be a module without an identifier; read the page"
                )


def ask_about_captions(rows, issues):
    """Take out the rows that are captions. Returns the identifiers of those that can be one."""
    counted = {r["id"] for r in rows if has_numbers(r)}
    asked, seen = set(), []
    below, after = "", None  # below: the identifier of the next row that is no caption
    for r in reversed(rows):
        if after and after["block"] is not r["block"] and not after["block"]["cut"]:
            below = ""
        after, kind = r, r["caption"]
        if not kind or kind == "number" and r["name"] or is_part(below, r["id"]):
            below = r["id"]  # a caption with its own part below is a heading
        elif kind != "number" and (re.search("[/.]", below) or kind == "open" and r["id"] not in counted):
            asked.add(r["id"])
            seen.append(
                f"p.{r['page']}: {r['line']!r} was read as module {r['id']} without LP, but can be a "
                f"caption; read the page and take it out if it is one"
            )
        else:
            r["skip"] = True
            seen.append(f"INFO p.{r['page']}: {r['line']!r} read as text between the rows, not as module {r['id']}")
    issues += seen[::-1]
    return asked


def ask_about_shared_identifiers(rows, issues):
    names = {}  # of every identifier: all it stands beside, with their pages
    for r in rows:
        if r["name"]:
            names.setdefault(r["id"], {}).setdefault(same_name(r["name"]), f"{r['name']!r} (p.{r['page']})")
    for key, found in names.items():
        if len(found) > 1:
            issues.append(
                f"{key}: different names under one identifier: {', '.join(found.values())}; only the first is in "
                "the working file. Read the pages: two modules need an entry each, with their own LP"
            )


def new_module(key, name, parents=()):
    return {"id": key, "name": name, "lp": None, "sws": None, "rows": [], "parts": [], "parents": [*parents]}


def modules_of(rows, issues):
    """The modules by identifier, with their rows and the wholes they are listed under. A group heading
    (no LP, no SWS) is the whole of the parts below it, until its table or semester ends."""
    modules, mixed, heading, block, group = {}, set(), None, None, None
    for r in rows:
        key = r["id"]
        if r["block"] is not block:
            # below a repeated header nothing tells whether the group goes on
            block, group, heading = r["block"], heading if r["block"]["cut"] else None, None
        mod = modules.setdefault(key, new_module(key, r["name"]))
        if not has_numbers(r):
            heading, group = key, None
            continue
        parent = None
        m = re.match(r"^(.*\d)[a-z]$", key)
        sub = "/" in key or "." in key
        if heading and sub:
            parent = heading  # a part listed under a group heading belongs to it
            if heading not in mixed and not is_part(key, heading) and any(is_part(k, heading) for k in modules):
                mixed.add(heading)
                issues.append(
                    f"p.{r['page']} {key} ({r['name']}): read as a part of {heading} like the rows above, but "
                    "can be a module of its own below that group; read the page"
                )
        elif sub:
            parent = re.split(r"[/.]", key)[0]
            if group and parent != group:
                issues.append(
                    f"p.{r['page']} {key} ({r['name']}): right below a repeated table header; it and "
                    f"the parts after it may still belong to {group} on the page before; read both pages"
                )
                group = None
        elif m:
            parent = m.group(1)
        if not sub:
            heading = group = None
        mod["name"] = mod["name"] or r["name"]
        mod["rows"].append(r)
        if parent and parent not in mod["parents"]:
            mod["parents"].append(parent)
        if parent and parent != mod["parents"][0]:
            issues.append(f"INFO {key}: listed under {mod['parents'][0]} and {parent}")
    return modules


def with_parts(modules, rows):
    """The modules with those that have no row of their own: the parts that a row lists in its name
    cell (without numbers, so without LP) behind its other parts, a whole before its first part."""
    order = list(modules)
    for r in rows:
        for key, name in r["parts"]:
            if key not in modules:
                at = order.index(r["id"]) + 1
                while at < len(order) and r["id"] in modules[order[at]]["parents"][:1]:
                    at += 1
                order.insert(at, key)
                modules[key] = new_module(key, name, [r["id"]])
    for key in list(order):
        for whole in modules[key]["parents"]:
            if whole not in modules:
                modules[whole] = new_module(whole, None)
                order.insert(order.index(key), whole)
            modules[whole]["parts"].append(key)
    return {key: modules[key] for key in order}


def read_credits(modules, issues):
    """Give every module the LP and SWS that its rows tell."""
    unsummed, repeated = [], []
    for key, mod in modules.items():
        if not mod["rows"]:
            continue
        who = f"{key} ({mod['name']})"
        pairs = [r for r in mod["rows"] if r["several"]]
        if pairs:
            shown = "; ".join(" and ".join(map(lp_text, r["several"])) for r in pairs)
            issues.append(
                f"{who}: LP in several columns ({shown}), left without LP; add them up only if "
                "the columns are semesters of one plan"
            )
            continue
        planned = [r for r in mod["rows"] if in_plan(r)]
        listed = [r for r in mod["rows"] if not in_plan(r)]
        totals = plan_totals(planned) if planned else []
        if planned:
            lps = [r["lp"] for r in planned]
            if None in lps:
                issues.append(f"{who}: a semester-plan row has no readable LP; read the page")
            if totals is None:
                unsummed.append(f"{who}: {' and '.join(map(lp_text, lps))} LP")
            else:
                own = [r["sws"] for r in planned if r["plan"] == planned[0]["plan"] and r["sws"] is not None]
                mod["lp"] = totals[0] if any(v is not None for v in lps) else None
                mod["sws"] = sum(own) or None
                if len(totals) > 1:
                    repeated.append(key)
                elif len(planned) > 1:
                    issues.append(f"INFO {who}: {len(planned)} semester rows summed to {lp_text(mod['lp'])} LP")
        if listed:
            first, found = listed[0], {r["lp"] for r in listed}
            if len(found) > 1:
                shown = ", ".join(lp_text(v) for v in sorted(found, key=lambda v: (v is None, v or 0)))
                issues.append(f"{who}: catalogue rows disagree on LP ({shown})")
            elif totals is None:
                pass
            elif mod["lp"] is None:
                mod["lp"], mod["sws"] = first["lp"], first["sws"]
            elif first["lp"] not in (None, mod["lp"]):  # a dash leaves the semester plan's
                issues.append(f"{who}: semester plan says {lp_text(mod['lp'])} LP, catalogue {lp_text(first['lp'])}")
        if mod["lp"] is None and totals is not None:
            cell = next((f": the LP cell says {r['unread']!r}" for r in mod["rows"] if r["unread"]), "")
            issues.append(f"{who}: no LP found{cell}; read the page (p.{mod['rows'][0]['page']})")
        if SLOT_RE.search(mod["name"]):
            mod["slot"] = True
            issues.append(f"INFO {who}: elective slot, LP not transferred to catalogue modules")

    if unsummed:
        issues.append(
            "more than one row in the semester plan, but not surely in different semesters of one plan, so "
            f"left without LP: {'; '.join(unsummed)}. Read the pages: add up only the semesters of one plan"
        )
    if repeated:
        issues.append(f"INFO listed in several semester plans with the same LP, counted once: {', '.join(repeated)}")


def add_up_parts(modules):
    for mod in modules.values():
        parts = [modules[key] for key in mod["parts"]]
        if parts and mod["lp"] is None and all(p["lp"] is not None and not p.get("slot") for p in parts):
            mod["lp"], mod["derived"] = sum(p["lp"] for p in parts), True


def ask_about_gaps(modules, rows, asked, issues):
    """Ask about modules without a name or, but for the identifiers `asked` about before, without any number."""
    first_page = {r["id"]: r["page"] for r in reversed(rows)}
    nameless = [f"{key} (p.{first_page[key]})" for key, mod in modules.items() if mod["name"] == ""]
    if nameless:
        issues.append(f"no name found: {', '.join(nameless)}; read the pages and write the names in the working file")
    empty = [
        f"{key} ({mod['name']})" for key, mod in modules.items()
        if not mod["rows"] and not mod["parts"] and not mod["parents"] and key not in asked
    ]
    if empty:
        issues.append(
            f"neither LP nor SWS nor parts, so read as group headings: {'; '.join(empty)}. They can be modules "
            "whose LP was not found; read the pages"
        )


def record_of(mod):
    """A module as the working file holds it."""
    rec = {key: mod[key] for key in ("id", "name", "lp", "sws")} | {"rows": len(mod["rows"])}
    if mod["parents"]:
        rec["parent"] = mod["parents"][0]
    return rec | {key: mod[key] for key in ("slot", "derived", "parts") if mod.get(key)}


def printed(rec):
    flags = ",".join(f for f in ("slot", "derived") if f in rec)
    parts = f" parts={','.join(rec['parts'])}" if "parts" in rec else ""
    return (
        f"  {rec['id']:<10} {lp_text(rec['lp']):>4} LP  {rec['name'] or '(no name)'}{parts}"
        f"{f' [{flags}]' if flags else ''}"
    )


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("--outdir", default=".")
    ap.add_argument("--major", default=None)
    a = ap.parse_args()
    if not shutil.which("pdftotext"):
        print("pdftotext missing: install poppler-utils and run again")
        sys.exit(3)

    reader = Reader()
    for page, words in words_by_page(a.pdf):
        reader.read_page(page, words)
    parts, issues = reader.parts, reader.issues
    if not rows_of(parts):
        for i in issues:
            print("  -", i)
        if reader.tables:
            print("NOT RECOGNISED: no row with an identifier (Nr. / Modul-ID); read the tables by hand.")
        else:
            print("NOT RECOGNISED: no table with the header columns SWS and LP and a name column.")
        sys.exit(1)

    read_names(parts, issues)
    asked = ask_about_captions(rows_of(parts), issues)
    rows = rows_of(parts)
    mark_plans(rows)
    modules = modules_of(rows, issues)
    ask_about_shared_identifiers(rows, issues)
    modules = with_parts(modules, rows)
    read_credits(modules, issues)
    add_up_parts(modules)
    ask_about_gaps(modules, rows, asked, issues)
    if not reader.checked:
        issues.append("INFO no 'Summe' line found: LP not cross-checked, compare with the PDF by hand")

    records = [record_of(mod) for mod in modules.values()]
    ask_about_signs([rec[key] for rec in records for key in ("id", "name")], issues)
    print(f"tables: {reader.tables}, rows: {len(rows)}, modules: {len(records)}, "
          f"'Summe' lines checked: {reader.checked}")
    for rec in records:
        print(printed(rec))

    if a.major:
        slug = FORBIDDEN_NAME.sub("-", a.major)
    else:
        slug = re.sub(r"[^A-Za-z0-9-]+", "-", Path(a.pdf).stem).strip("-")
    outdir = Path(a.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    out = outdir / f"plan_{slug}.json"
    out.write_text(json.dumps({"source": Path(a.pdf).name, "modules": records},
                              ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"written: {out}")

    if issues:
        print("ISSUES:")
        for i in issues:
            print("  -", i)
    sys.exit(2 if any(not i.startswith("INFO") for i in issues) else 0)


if __name__ == "__main__":
    main()
