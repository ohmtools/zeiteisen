#!/usr/bin/env python3
"""Shrink a module handbook PDF (Modulhandbuch) to a compact, readable digest.

Usage:
    python3 degree/handbook_digest.py <handbook.pdf> [--out FILE]

Module handbooks run 80-260 pages, mostly running headers/footers, layout
whitespace and literature lists. Reading them raw costs far too many tokens.
This script keeps the text and its label/value layout but:

  * removes running page headers/footers and page numbers,
  * compresses layout whitespace and drops blank lines,
  * drops literature lists (label "Literatur..." up to the next field label or
    a centred module title); "Literatur" within the value of another field and
    lines that can be a module title stay, as do further columns of a table
    beside a dropped field ("Ü  2  Präsenz  75" beside the lecturers),
  * marks each PDF page as `=== p.N ===`,
  * prints the table of contents (lines with dotted leaders) as an index,
  * names the pages without text (scans): what they hold is not in the digest.

It does NOT decide which text belongs to which module: layouts differ too
much between faculties. Use the index and `grep -n` on the digest to find
each module, then read that range (see instructions.md, step 2).
Needs: poppler-utils (pdftotext); exit code 3 when it is missing.
"""

import argparse
import re
import shutil
import subprocess
import sys
from collections import Counter
from pathlib import Path

sys.dont_write_bytecode = True  # no cache file in the skill's folder
from parse_studyplan import plain, without_text  # noqa: E402

DROP_LABEL = re.compile(
    r"^(\s*)((?:Empfohlene )?Literatur(?:angaben?|hinweise?|verzeichnis|listen?|empfehlung(?:en)?|quellen?)?"
    r"|Literature|Reading list|Kontakt"
    r"|Dozent\S*|Modulverantwort\w*|Kursniveau|Frist des Moduls"
    r"|Datum der letzten Änderung)(:|\s{2,}|\s*$|\s*\()"
)
LITERATURE = re.compile(r"\s*(\w+ )?Literatur|\s*Reading")
# hours of a class or of study, in a column of their own
HOURS = re.compile(
    r"(?:^|(?<=\s\s))(?:SU|Ü|Pr|V|S|P|Präsenz\w*|Eigenstudium|Selbststudium|Gesamt)\s+(?:\d|[-–](?=\s|$))"
)
PAGE_NO = re.compile(
    r"^\s*(-\s*\d+\s*-|\d+\s*(von|of)\s*\d+|Seite\s+\d+(\s*(von|/)\s*\d+)?)\s*$"
)
# a page number only at the page's edge: elsewhere the value of a field ("4", "4 / 2")
BARE_NO = re.compile(r"^\s*\d+(\s*/\s*\d+)?\s*$")
TITLE_LINES = 3  # of a module's title, with its translation, at most
TOC_LINE = re.compile(r"^(.*?\S)\s*\.{4,}\s*(\d+)\s*$")


def norm(line):
    """A line without its numbers, but with those in a code, which can be all that tells a module: "MOD1"."""
    return " ".join(w if re.search(r"[^\W\d_]", w) else re.sub(r"\d+", "#", w) for w in line.split())


def edge_lines(page):
    """A page's first and last non-blank line, where running headers and
    footers sit: {line index: (side, normalised text)}."""
    filled = [i for i, line in enumerate(page) if line.strip()]
    if not filled:
        return {}
    first, last = filled[0], filled[-1]
    return {last: ("bottom", norm(page[last])), first: ("top", norm(page[first]))}


def without_running_lines(pages):
    """The pages without their running headers and footers: lines (digits normalised) at the very
    top or bottom of >= 85 % of pages, removed only there. Strict on purpose: repeated field lines
    such as "Umfang: 4 SWS" (one module per page puts them on every page) must never disappear; a
    missed header line (a second one, one above the page number) only costs a few tokens."""
    edges = [edge_lines(page) for page in pages]
    seen = Counter(edge for page in edges for edge in set(page.values()))
    running = {edge for edge, count in seen.items() if len(edge[1]) >= 15 and count >= max(3, 0.85 * len(pages))}
    return [
        [line for i, line in enumerate(page) if edge.get(i) not in running]
        for page, edge in zip(pages, edges)
    ]


def contents_and_text(no, page):
    """What a page holds beside its number: the entries of a table of contents, and the other lines,
    each with the number of blank lines above it; a page break counts as one."""
    entries, text = [], []
    filled = [i for i, line in enumerate(page) if line.strip()]
    blank = 0
    for i, line in enumerate(page):
        if not line.strip():
            blank += 1
        elif PAGE_NO.match(line) or i in (filled[0], filled[-1]) and BARE_NO.match(line):
            continue
        elif no <= 8 and (m := TOC_LINE.match(line)):
            entries.append(f"p.{no}: {' '.join(m.group(1).split())} ... {m.group(2)}")
        else:
            text.append((line, blank if text else 1))
            blank = 0
    return entries, text


def indent(line):
    return len(line) - len(line.lstrip())


def field_name(line):
    return re.split(r"\s{2,}", line.strip())[0]


class ValueColumn:
    """Where the values of the current field start, told by the lines above."""

    def __init__(self):
        self.label, self.value = 0, None
        self.usual = None  # of the last field that had a value

    def holds(self, line):
        """Whether `line` goes on with the value of the field above, so that a field's name in
        front of it is text ("Literatur (Recherche und Zitieren)")."""
        ind = indent(line)
        return self.value is not None and ind > self.label + 1 and ind >= self.value - 2

    def read(self, line):
        if self.holds(line):
            return
        ind = indent(line)
        gap = re.search(r"\S\s{2,}(?=\S)", line)
        if gap is None and self.value is None and ind > self.label + 1:
            self.value = ind  # below a label without a value
        else:
            self.label, self.value = ind, gap.end() if gap else None
        self.usual = self.value or self.usual


def other_columns(line, start, literature):
    """What stands on a dropped line in the columns after the field's own value, which starts at
    `start`: every further column, but beside literature, whose text can hold wide gaps, only hours."""
    text = line[start:]
    hours = HOURS.search(text)
    at = hours.start() if hours else len(text)
    if not literature:
        # a line that starts further in than the value has text in the other columns only
        gap = re.search(r"\S\s{2,}(?=\S)|^\s{4,}", text)
        at = min(at, gap.end() if gap else at)
    return re.sub(r"\s{3,}", "   ", text[at:].strip())


def outermost_labels(pages):
    """The labels' column: the leftmost where several names come again and again."""
    names = Counter((indent(line), field_name(line)) for page in pages for line in page if line.strip())
    columns = Counter(ind for (ind, _), count in names.items() if count > 2)
    return min((ind for ind, count in columns.items() if count > 1), default=None)


class Digest:
    """The lines of a handbook less the fields with literature, staff and contact."""

    def __init__(self, outer):
        self.lines, self.dropped = [], 0
        self.outer = outer  # see outermost_labels
        self.column = ValueColumn()
        self.fields = set()  # of the current module: one that comes again starts the next
        # the field being dropped (can span pages): (column of its label, column where its values
        # start; None while the next line has to tell, whether it is literature)
        self.field = None
        # its lines that stand below a blank line or page break, as (place in `lines`, lines); the
        # last can turn out to be the title of a module
        self.blocks = []

    def add(self, line, gap):
        """Read the next line, with `gap` blank lines above it."""
        ind = indent(line)
        text = " " * min(ind // 4, 10) + re.sub(r" {3,}", "   ", line.strip())
        if self.field and self.goes_on(line, ind, gap):
            if gap:
                self.blocks.append((len(self.lines), []))
            if self.blocks:
                self.blocks[-1][1].append(text)
            self.drop(other_columns(line, *self.field[1:]))
            return
        self.field, self.blocks = None, []
        label = DROP_LABEL.match(line)
        if self.column.holds(line):
            if ind != self.outer and not re.match(r"\s*\S+( \S+)*\s{3,}\S", line):
                label = None
        else:
            name = field_name(line)
            self.fields = {name} if name in self.fields else self.fields | {name}
        self.column.read(line)
        if not label:
            self.lines.append(text)
            return
        rest = line[label.end() :]
        start = len(line) - len(rest.lstrip())
        literature = bool(LITERATURE.match(label.group(2)))
        self.field = len(label.group(1)), start if rest.strip() else None, literature
        self.drop(other_columns(line, start, literature))

    def goes_on(self, line, ind, gap):
        """Whether a line is part of the field being dropped. Where a module starts instead, the
        dropped lines that can be its title are put back."""
        label, value, literature = self.field
        if value is None:
            # an indented next line holds the value; one at the label's column means that there is none
            if ind <= label + 3:
                return False
            value = gap and self.column.usual or ind
            self.field = label, value, literature
        # a line starting clearly left of the value column, or no further in than
        # the label itself (values set in little), is the next field's label
        if ind <= label or ind < value - 6:
            if field_name(line) in self.fields:
                self.put_back()
            return False
        # a centred module title: it stands apart and starts elsewhere
        if gap > 1 or gap and abs(ind - value) > 3:
            self.put_back()
            return False
        return True

    def drop(self, beside):
        self.dropped += 1
        if beside:
            self.lines.append(beside)

    def put_back(self):
        """Write the last dropped blocks that can be a title to their places."""
        count = 0
        for at, block in reversed(self.blocks):
            if count + len(block) > TITLE_LINES:
                break
            self.lines[at:at] = block
            count += len(block)
        self.dropped -= count


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("--out")
    args = ap.parse_args()
    if not shutil.which("pdftotext"):
        print("pdftotext missing: install poppler-utils and run again")
        return 3

    raw = subprocess.run(
        ["pdftotext", "-enc", "UTF-8", "-layout", args.pdf, "-"],
        capture_output=True,
        encoding="utf-8",
        check=True,
    ).stdout
    pages = [p.split("\n") for p in plain(raw).split("\f")]
    if pages and not "".join(pages[-1]).strip():
        pages.pop()

    toc, digest, unread = [], Digest(outermost_labels(pages)), []
    for no, page in enumerate(without_running_lines(pages), 1):
        digest.lines.append(f"=== p.{no} ===")
        entries, text = contents_and_text(no, page)
        toc += entries
        if not entries and not text:
            unread.append(no)
        for line, gap in text:
            digest.add(line, gap)

    kept = "\n".join(digest.lines) + "\n"
    target = (
        Path(args.out) if args.out else Path(args.pdf).with_suffix(".digest.txt").name
    )
    Path(target).write_text(kept, encoding="utf-8")

    print(
        f"{len(pages)} pages; {len(raw)} -> {len(kept)} chars "
        f"(~{len(kept) // 4} tokens); {digest.dropped} literature/staff/contact lines dropped"
    )
    print(f"digest written to {target}")
    if unread:
        print(without_text(unread))
    if toc:
        print(f"\nTABLE OF CONTENTS ({len(toc)} entries; page numbers as printed):")
        print("\n".join(toc))
    else:
        print(
            "\nNo table of contents with dotted leaders found; find modules with grep "
            "(e.g. for 'Modul', 'Modulbezeichnung', 'Modultitel')."
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
