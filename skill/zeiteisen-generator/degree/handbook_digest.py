#!/usr/bin/env python3
"""Shrink a module handbook PDF (Modulhandbuch) to a compact, readable digest.

Usage:
    python3 degree/handbook_digest.py <handbook.pdf> [--out FILE]

Module handbooks run 80-260 pages, mostly running headers/footers, layout
whitespace and literature lists. Reading them raw costs far too many tokens.
This script keeps the text and its label/value layout but:

  * removes running page headers/footers and page numbers,
  * compresses layout whitespace and drops blank lines,
  * drops literature lists (label "Literatur..." up to the next field label),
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
    r"^(\s*)(Literatur\w*|Empfohlene Literatur\w*|Literature|Reading list|Kontakt"
    r"|Dozent\S*|Modulverantwort\w*|Kursniveau|Frist des Moduls"
    r"|Datum der letzten Änderung|Voraussetzung für)(:|\s{2,}|\s*$|\s*\()"
)
PAGE_NO = re.compile(
    r"^\s*(-\s*\d+\s*-|\d+\s*(von|of)\s*\d+|Seite\s+\d+(\s*(von|/)\s*\d+)?)\s*$"
)
# a page number only at the page's edge: elsewhere the value of a field ("4", "4 / 2")
BARE_NO = re.compile(r"^\s*\d+(\s*/\s*\d+)?\s*$")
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

    toc, out, dropped = [], [], 0
    # while dropping a block: the column its values start in (can span pages);
    # pending = label column of a label line without a value (next line decides);
    # label_col = label column of the block being dropped
    drop_col, pending, label_col = None, None, 0
    for no, (p, edge) in enumerate(zip(pages, edges), 1):
        out.append(f"=== p.{no} ===")
        filled = [i for i, line in enumerate(p) if line.strip() and edge.get(i) not in running]
        ends = {filled[0], filled[-1]} if filled else set()
        for i, line in enumerate(p):
            if not line.strip() or edge.get(i) in running:
                continue
            if PAGE_NO.match(line) or (i in ends and BARE_NO.match(line)):
                continue
            m = TOC_LINE.match(line)
            if m and no <= 8:
                toc.append(f"p.{no}: {' '.join(m.group(1).split())} ... {m.group(2)}")
                continue
            ind = indent(line)
            if pending is not None:
                # label without a value: an indented next line holds its value;
                # a line at the label column means the field was empty
                drop_col = ind if ind > pending + 3 else None
                pending = None
            if drop_col is not None:
                # a line starting clearly left of the value column, or no further in
                # than the label itself (values set in little), is the next field label
                if ind <= label_col or ind < drop_col - 6:
                    drop_col = None
                else:
                    dropped += 1
                    continue
            d = DROP_LABEL.match(line)
            if d:
                rest = line[d.end() :]
                label_col = len(d.group(1))
                if rest.strip():
                    drop_col = len(line) - len(rest.lstrip())
                else:
                    pending = label_col
                dropped += 1
                continue
            text = re.sub(r" {3,}", "   ", line.strip())
            out.append(" " * min(ind // 4, 10) + text)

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
