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
  * prints the table of contents (lines with dotted leaders) as an index.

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
    return re.sub(r"\d+", "#", " ".join(line.split()))


def edge_lines(page):
    """A page's first and last non-blank line, where running headers and
    footers sit: {line index: (side, normalised text)}."""
    filled = [i for i, line in enumerate(page) if line.strip()]
    if not filled:
        return {}
    first, last = filled[0], filled[-1]
    return {last: ("bottom", norm(page[last])), first: ("top", norm(page[first]))}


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


def other_columns(line, start=0, staff=False):
    """What stands on a dropped line in the columns after the field's own value, which starts at
    `start`. Beside the staff every further column is kept, beside literature, whose text can hold
    wide gaps, and below the first line only hours."""
    text = line[start:]
    hours = HOURS.search(text)
    at = hours.start() if hours else len(text)
    if staff:
        gap = re.search(r"\S\s{2,}(?=\S)", text)
        at = min(at, gap.end() if gap else at)
    return re.sub(r"\s{3,}", "   ", text[at:].strip())


def put_back(blocks, out):
    """Write the last dropped blocks that can be a title to their places; returns their number of lines."""
    count = 0
    for at, block in reversed(blocks):
        if count + len(block) > TITLE_LINES:
            break
        out[at:at] = block
        count += len(block)
    return count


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
    pages = [p.split("\n") for p in raw.split("\f")]
    if pages and not "".join(pages[-1]).strip():
        pages.pop()

    # running headers/footers: lines (digits normalised) at the very top or
    # bottom of >= 85 % of pages, removed only there. Strict on purpose:
    # repeated field lines such as "Umfang: 4 SWS" (one module per page puts
    # them on every page) must never disappear; a missed header line (a
    # second one, one above the page number) only costs a few tokens.
    edges = [edge_lines(p) for p in pages]
    seen = Counter()
    for edge in edges:
        seen.update(set(edge.values()))
    running = {
        k
        for k, c in seen.items()
        if len(k[1]) >= 15 and c >= max(3, 0.85 * len(pages))
    }

    # the labels' column: the leftmost where several names come again and again
    names = Counter((indent(line), field_name(line)) for p in pages for line in p if line.strip())
    columns = Counter(ind for (ind, _), count in names.items() if count > 2)
    outer = min((ind for ind, count in columns.items() if count > 1), default=None)

    toc, out, dropped = [], [], 0
    # while dropping a block: the column its values start in (can span pages);
    # pending = label column of a label line without a value (next line decides);
    # label_col = label column of the block being dropped
    drop_col, pending, label_col = None, None, 0
    # blocks: the dropped lines that stand below a blank line or page break, as
    # (place in out, lines); the last can turn out to be the title of a module
    blocks, column = [], ValueColumn()
    fields = set()  # of the current module: one that comes again starts the next
    for no, (p, edge) in enumerate(zip(pages, edges), 1):
        out.append(f"=== p.{no} ===")
        filled = [i for i, line in enumerate(p) if line.strip() and edge.get(i) not in running]
        ends = {filled[0], filled[-1]} if filled else set()
        blank, top = 0, True
        for i, line in enumerate(p):
            if not line.strip():
                blank += 1
                continue
            if edge.get(i) in running:
                continue
            if PAGE_NO.match(line) or (i in ends and BARE_NO.match(line)):
                continue
            m = TOC_LINE.match(line)
            if m and no <= 8:
                toc.append(f"p.{no}: {' '.join(m.group(1).split())} ... {m.group(2)}")
                continue
            ind = indent(line)
            gap = 1 if top else blank  # blank lines above; a page break counts as one
            blank, top = 0, False
            text = " " * min(ind // 4, 10) + re.sub(r" {3,}", "   ", line.strip())
            if pending is not None:
                # label without a value: an indented next line holds its value;
                # a line at the label column means the field was empty
                drop_col = ind if ind > pending + 3 else None
                if drop_col is not None and gap:
                    drop_col = column.usual or drop_col
                pending = None
            if drop_col is not None:
                # a line starting clearly left of the value column, or no further in
                # than the label itself (values set in little), is the next field label
                if ind <= label_col or ind < drop_col - 6:
                    drop_col = None
                    if field_name(line) in fields:
                        dropped -= put_back(blocks, out)
                # a centred module title: it stands apart and starts elsewhere
                elif gap > 1 or gap and abs(ind - drop_col) > 3:
                    drop_col = None
                    dropped -= put_back(blocks, out)
                else:
                    if gap:
                        blocks.append((len(out), []))
                    if blocks:
                        blocks[-1][1].append(text)
                    dropped += 1
                    if beside := other_columns(line):
                        out.append(beside)
                    continue
            blocks = []
            d = DROP_LABEL.match(line)
            if d and column.holds(line) and ind != outer and not re.match(r"\s*\S+( \S+)*\s{3,}\S", line):
                d = None
            if not column.holds(line):
                name = field_name(line)
                fields = {name} if name in fields else fields | {name}
            column.read(line)
            if d:
                rest = line[d.end() :]
                start = len(line) - len(rest.lstrip())
                label_col = len(d.group(1))
                if rest.strip():
                    drop_col = start
                else:
                    pending = label_col
                dropped += 1
                if beside := other_columns(line, start, not LITERATURE.match(d.group(2))):
                    out.append(beside)
                continue
            out.append(text)

    digest = "\n".join(out) + "\n"
    target = (
        Path(args.out) if args.out else Path(args.pdf).with_suffix(".digest.txt").name
    )
    Path(target).write_text(digest, encoding="utf-8")

    print(
        f"{len(pages)} pages; {len(raw)} -> {len(digest)} chars "
        f"(~{len(digest) // 4} tokens); {dropped} literature/staff/contact lines dropped"
    )
    print(f"digest written to {target}")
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
