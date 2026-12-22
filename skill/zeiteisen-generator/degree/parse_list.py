#!/usr/bin/env python3
"""Read the codes and German names from an official faculty abbreviation list
("Abkürzungen" / Abkürzungsverzeichnis: columns Fachkürzel | Typ | Fach).
This is step 1 of the degree task.

Usage:
    python3 degree/parse_list.py <list.pdf> [--outdir DIR]

What it does (rules: instructions.md in this folder, step 1):
  1. Reads word positions (pdftotext -bbox) and finds the three columns from
     the header line "Fachkürzel Typ Fach" on each page.
  2. Rebuilds rows: a line with text in the code column starts a new row, all of
     that text is its code ("MOD 2"; an issue where it can be two); name words
     below it (wrapped names) belong to the same row, in vertically centred
     cells those above it too; a line that can be either is an issue. Page headers and
     footers are skipped; a footer without the word "Seite" is told by its
     text, which stands at one height on several pages, and by its distance
     from the table; what can be either is an issue.
  3. Groups rows by code (exact spelling), cleans each name (drops a leading
     repetition of the code, drops trailing course-type words such as
     "Praktikum" / "Übung", each with the dash or colon beside it, but not after
     an adjective, `mit`, `inkl.` or a number like `1.`; where the word before
     can be a noun too, the name keeps the type word and is an issue), and
     picks one German name per code.
  4. Prints the rows per code, the chosen name, and ISSUES; writes
     <outdir>/list_<faculty>.json: {"faculty", "semester", "entries":
     [{"code", "de", "types"}]} in list order. This is a working file, not a
     deliverable; the .degree file is built from it.

Exit code 0 = no issues, 2 = issues need a decision (usually a question for
the user), 1 = not recognised, 3 = poppler-utils missing.
Needs: poppler-utils.
"""

import argparse
import json
import re
import shutil
import subprocess
import sys
from collections import OrderedDict
from pathlib import Path
from statistics import median
from xml.etree import ElementTree as ET

sys.dont_write_bytecode = True  # no cache file in the skill's folder
from parse_studyplan import lines_above  # noqa: E402

# The endings of an adjective before a course-type word, each with the words it needs before it:
# "Begleitendes Seminar" stands alone, "begleitender Übung" only after "mit" and the like.
WITH = r"mit|zu|von|bei|aus|nach|inkl\.|inklusive|einschließlich"
DATIVE = "dem|einem|im|am|zum|vom|beim"
NEUTER = {"es": "", "em": WITH, "en": DATIVE}
FEMININE = {"e": "", "er": WITH, "en": "der|einer|zur"}
PLURAL = {"e": "", "er": "", "en": rf"{WITH}|den|der|die"}
MASCULINE = {"er": "", "em": WITH, "en": DATIVE}

# Course-type words that are not part of the subject name (checked at the end of a name).
TYPE_WORDS = {
    "Praktikum": NEUTER,
    "Pr": NEUTER,
    "Übung": FEMININE,
    "Übungen": PLURAL,
    "Uebung": FEMININE,
    "Ue": FEMININE,
    "Seminar": NEUTER,
    "Vorlesung": FEMININE,
    "SU": MASCULINE,
}

ADJECTIVE = re.compile(r"(isch|lich|ig|iert|andt|end|ell|al|iv|är)?(e[mnrs]?)$")
CLEAR = ("isch", "lich", "ig", "iert", "andt")  # nouns end like the others: "Legende", "Signale"
# Adjectives without such an ending, and "Geführte", "Rechnergestützte". Any other single word is
# far likelier a noun: "Werkstoffe Übung".
PLAIN = re.compile(
    r"^(offen|allgemein|weiter|ander|neu|klein|groß|höher|kurz|lang|erst|zweit|dritt|viert"
    r"|separat|privat|komplett)er?$|(frei|sam|bar|haft|los|ern)er?$|(ge|be|ver)(?!\w*mente$)\w+(t|en)er?$",
    re.IGNORECASE,
)
NOUN = re.compile(r"(w|wochen)endes?$|[^e]ie$", re.IGNORECASE)  # "Energiewende", "Kategorie"

HEADER = ("Fachkürzel", "Typ", "Fach")

# Any short type token (not only the known SU/Pr/Ue/...): a type this script has
# never seen still makes a row.
TYPE = r"[A-ZÄÖÜ][A-Za-zÄÖÜäöü]{0,3}(?:/[A-ZÄÖÜ][A-Za-zÄÖÜäöü]{0,3})*"

# "Beispiel-" / "und Musterkunde": the hyphen is part of the name, a space follows
JOIN_WORDS = ("und", "u.", "oder", "bzw.", "sowie", "&")
# no name ends with these: "Beispielfach mit Übung" stays whole
LINKS = (
    *JOIN_WORDS,
    *f"{WITH}|{DATIVE}".replace("\\", "").split("|"),
    *"ohne in zur der die das den des für + inkl incl. einschl. samt nebst".split(),
    *"ein eine einen einer eines als an auf durch über unter vor".split(),
)
# "Beispielfach - Praktikum", "Beispielfach: Übung"; in "Beispiel- Praktikum" the hyphen is the name's
SEPARATOR = re.compile(r"(\s+[-–—/|]|\s*[:,;–—])+$")
# "MOD3 - Beispielfach", "MOD3: Beispielfach", but not "ABC- und DEF-Technik"
CODE_SEPARATOR = re.compile(r"\s*[:|]\s*|\s+[-–—]\s*|[-–—]\s+(?!(und|u\.|oder|bzw\.|sowie|&)\s)")


def pages(pdf):
    xml = subprocess.run(
        ["pdftotext", "-enc", "UTF-8", "-bbox", str(pdf), "-"],
        capture_output=True,
        encoding="utf-8",
        check=True,
    ).stdout
    root = ET.fromstring(re.sub(r'xmlns="[^"]+"', "", xml))
    for page in root.iter("page"):
        yield [
            (
                w.text or "",
                float(w.get("xMin")),
                float(w.get("yMin")),
                float(w.get("xMax")),
                float(w.get("yMax")),
            )
            for w in page.iter("word")
        ]


def header(words):
    """The three header words, taken from the one line that holds them all:
    "Typ" and "Fach" can stand in a subject name too."""
    for start in words:
        if start[0] == HEADER[0]:
            line = [w for w in words if abs(w[2] - start[2]) < 3 and w[1] >= start[1]]
            line.sort(key=lambda w: w[1], reverse=True)  # of two "Fach" the left one counts
            head = {w[0]: w for w in line if w[0] in HEADER}
            if len(head) == len(HEADER):
                return head
    return {w[0]: w for w in words if w[0] in HEADER}


def lines_of(words):
    """The words line by line from top to bottom, each line from left to right."""
    lines = []
    for w in sorted(words, key=lambda w: w[2]):
        if lines and w[2] - lines[-1][0][2] < 3:
            lines[-1].append(w)
        else:
            lines.append([w])
    return [sorted(line, key=lambda w: w[1]) for line in lines]


def is_text(line):
    """Whether a line is running text: no gap between two words as wide as between columns."""
    return all(b[1] - a[3] < 0.6 * (a[4] - a[2]) for a, b in zip(line, line[1:]))


def is_row(line, x_type, x_name, code_words=1):
    # a code is one word; "Fakultät: xyz" and "Stand 15.09.2026" are two
    code = [w for w in line if w[1] < x_type]
    typ = "".join(w[0] for w in line if x_type <= w[1] < x_name)
    return 1 <= len(code) <= code_words and re.fullmatch(TYPE, typ)


def is_code(word):
    """Whether a word can be a code, unlike "Technik", "Stand" or a page number."""
    return re.search(r"\d|[A-ZÄÖÜ]{2}", word) and re.search(r"[^\W\d]", word)


def footer(words, y_top, x_type, x_name):
    """Where the page footer ("Seite N Fakultät: ...") starts. "Seite" in the name
    column can be a name: there it needs a number after it and no row beside or below it."""
    below = [w for w in words if w[2] > y_top]
    last_row = max((l[0][2] for l in lines_of(below) if is_row(l, x_type, x_name)), default=y_top)
    left, right = [], []
    for word, x0, y0, *_ in below:
        if word != "Seite":
            continue
        if x0 < x_name:
            left.append(y0)
        elif y0 > last_row + 3 and any(
            w[1] > x0 and abs(w[2] - y0) < 3 and re.search(r"\d", w[0]) for w in below
        ):
            right.append(y0)
    return min(left, default=max(right, default=1e9))


def cut_footers(tables):
    """Take page footers without the word "Seite" out of the lines of `tables` (one per page).
    Only the lines below the last row with a type are looked at. Yields (page, text, whether it
    stays in the table, whether that is sure)."""
    heights = [w[4] - w[2] for t in tables for line in t["lines"] for w in line]
    two_lines = 2 * median(heights) if heights else 0
    edges, rows_apart, lines_apart = set(), [], []

    def codes(t, line):
        return [w[0] for w in line if w[1] < t["columns"][0]]

    def name_x(t, line):
        return next((w[1] for w in line if w[1] >= t["columns"][1]), None)

    def aligned(t, line, set_in=3):
        """Whether a line has a name that starts where names do."""
        x = name_x(t, line)
        return x is not None and any(-3 < x - edge < set_in for edge in edges)

    for t in tables:
        for above, line in zip([None, *t["lines"]], t["lines"]):
            if is_row(line, *t["columns"]) and is_code(line[0][0]):
                edges.add(name_x(t, line))
                rows_apart += [line[0][2] - above[0][2]] if above else []
            elif above and not codes(t, line):
                lines_apart.append(line[0][2] - above[0][2])
    edges.discard(None)
    if not edges:
        return
    row = median(rows_apart) if rows_apart else two_lines
    wrap = 1.3 * max((d for d in lines_apart if d <= two_lines), default=row)

    def is_far(gap):
        return gap > max(1.5 * row, two_lines)

    def same(a, b):
        """Whether two lines stand at one height and differ in numbers only, as a footer does."""
        a_text, b_text = ([re.search(r"[^\W\d]", w[0]) and w[0] for w in line] for line in (a, b))
        return abs(a[0][2] - b[0][2]) < 2 and a_text == b_text

    def below(t, footers=()):
        """(line, far from the table, stays in it, sure) for the lines below the last row."""
        lines, columns = t["lines"], t["columns"]
        last = -1
        for i, line in enumerate(lines):
            # a code printed as two words ("ABC 1") makes a row too, if its name stands like the others
            row_like = is_row(line, *columns) or is_row(line, *columns, 9) and aligned(t, line)
            if row_like and not any(same(line, f) for f in footers):
                gap = line[0][2] - (lines[i - 1][0][2] if i else t["y_top"])
                if is_code(codes(t, line)[0]) or not is_far(gap):
                    last = i
        y = lines[last][0][2] if last >= 0 else t["y_top"]
        for line in lines[last + 1 :]:
            code, gap = codes(t, line), line[0][2] - y
            far, like_code = is_far(gap), len(code) == 1 and is_code(code[0])
            typed, named = is_row(line, *columns), aligned(t, line)
            if not like_code and any(same(line, f) for f in footers):
                stays, sure = False, True
            elif not code:  # a wrapped line can be set in a little
                stays, sure = not far, far or gap <= wrap and aligned(t, line, 20)
            elif like_code or typed or named and not is_text(line):
                stays, sure = True, len(code) == 1 and not far or like_code and (typed or named)
            else:
                stays, sure = False, far
            yield line, far, stays, sure
            if stays and (sure or not far):
                y = line[0][2]

    # a footer stands at one height on several pages, on one of them far from the table
    footers = [
        line
        for t in tables
        for line, far, *_ in below(t)
        if far and any(same(line, other) for u in tables if u is not t for other in u["lines"])
    ]
    for t in tables:
        lines = list(below(t, footers))
        t["lines"] = t["lines"][: len(t["lines"]) - len(lines)]
        for line, _, stays, sure in lines:
            t["lines"] += [line] if stays else []
            if not (stays and sure):
                yield t["page"], " ".join(w[0] for w in line), stays, sure


def one_code(words, page, issues):
    """The words of one line in the code column as one word: "MOD 2" is one code."""
    code = " ".join(w[0] for w in words)
    if not is_text(words) or sum(bool(re.search(r"\d", w[0])) for w in words) > 1 or re.search(r"[,;]| \W", code):
        issues.append(
            f"p.{page}: {code!r} was read as one code, but can be several, or a code and something else; "
            "look at the page"
        )
    return (code, *words[0][1:3], *words[-1][3:])


def reading_order(t, issues):
    """The words of a table in the order of its rows: a code, its type, its name. In vertically
    centred cells a name starts above its code. A line nearer to the code below it than to the
    text above, but not surely part of that code's name, stays above and is an issue."""
    lines, (x_type, x_name) = t["lines"], t["columns"]
    part = [{"y": line[0][2], "text": " ".join(w[0] for w in line)} for line in lines]
    for e, line in zip(part, lines):
        if line[0][1] < x_type:
            e |= {"id": line[0][0], "name": any(w[1] >= x_name for w in line)}
    above = lines_above(part)
    if any(above.values()):
        codes = [part[i]["id"] for i, k in above.items() if k]
        issues.append(f"INFO p.{t['page']}: names in vertically centred cells: {codes}")

    # by how much each line above a row is nearer to it than to the text above
    nearer = {
        i: 2 * part[i - 1]["y"] - part[i - 2]["y"] - part[i]["y"]
        for i, k in above.items()
        if not k and i > 1 and "id" not in part[i - 1]
    }
    centred = any(above.values()) or any(v > 1 for v in nearer.values())
    order, end = [], 0
    for i, k in above.items():
        order += sum(lines[end : i - k], [])
        order.append(one_code([w for w in lines[i] if w[1] < x_type], t["page"], issues))
        order += [w for w in lines[i] if x_type <= w[1] < x_name]
        order += sum(lines[i - k : i], [])
        order += [w for w in lines[i] if w[1] >= x_name]
        end = i + 1
        # where cells are centred, equal distances tell nothing
        below = i + 1 < len(part) and "id" not in part[i + 1]
        if nearer.get(i, -2) > (-1 if centred and below else 1):
            issues.append(
                f"p.{t['page']}: {part[i - 1]['text']!r} was read as the end of the name above "
                f"{part[i]['id']!r}, but can be the start of that code's name; look at the page"
            )
    return order + sum(lines[end:], [])


def bare(code):
    """A code without a leading lower-case mark (`mMOD1` = `MOD1`), for comparing."""
    return re.sub(r"^[a-z](?=[A-Z][A-Z\d]|\d{3})", "", code).lower()


def norm(s):
    return re.sub(r"\s+", "", s).lower()


def is_adjective(words, type_word):
    """Whether the last of `words`, the one before `type_word`, is an adjective, so that the type
    word belongs to the name, and the doubt about it: 0 none, 1 there are exceptions, 2 it can as
    well be a noun ("Begleitende Übung", "Legende Übung"). In doubt the name stays whole."""
    word, before = words[-1], " ".join(words[:-1])
    if word.lower() in LINKS:
        return True, 0
    m = ADJECTIVE.search(word)
    if not m or NOUN.search(word):
        return False, 0
    suffix, ending = m.groups()
    needs = TYPE_WORDS[type_word].get(ending)
    # after "des" an adjective ends in -en: "Bau eines Tisches Praktikum"
    if needs is None and suffix not in CLEAR or re.search(r"\b(des|eines)$", before) and ending == "es":
        return False, 0
    governed = needs and re.search(rf"\b({needs})( \S+{ending}| und)*$", before, re.IGNORECASE)
    fits = needs == "" or governed
    if word[0].islower():
        if suffix in CLEAR or governed or fits and re.search(r"(,|\b(und|oder|sowie))$", before):
            return True, 0
        return (True, 2) if fits or suffix else (False, 0)
    if fits and (suffix in CLEAR or suffix and ending in ("es", "em")):
        # "Technische Übung", but also "Tische Übung"
        return True, 1 if len(words) == 1 and ending in ("e", "er") else 0
    if fits and ending == "es" and all(w.endswith("es") for w in words):
        return True, 1  # "Freies Praktikum", but also "Services Praktikum"
    if not fits:
        return (True, 2) if suffix in ("isch", "lich", "ig") else (False, 0)
    if suffix == "end" or suffix and governed or len(words) == 1 and (suffix or PLAIN.search(word)):
        return True, 2
    return False, 1 if suffix or len(words) == 1 else 0  # "Zwei Signale Übung"


def without_code(code, name):
    n = " ".join(name.split())
    # leading repetition of the code, possibly with spaces or glued to the next word
    c = norm(code)
    squashed = ""
    for i, ch in enumerate(n):
        if not ch.isspace():
            squashed += ch.lower()
        if squashed == c:
            rest = n[i + 1 :]
            separator = CODE_SEPARATOR.match(rest)
            if separator:
                n = rest[separator.end() :]
                break
            # "ABC / DEF Technik": the code is one of several in the name
            if re.match(r"\s*[/,;+&]|\s+(und|oder)\s", rest):
                break
            glued = rest[:1] not in ("", " ")
            # "mMOD5/2B Beispiel..." for code "mMOD5/2": the glued "B" belongs to another code; keep
            if glued and len(rest.split()[0]) <= 2:
                break
            # "Technik" for code "TEC": letters glued to letters are one word, not a code repetition
            if glued and code[-1].isalpha() and rest[0].isalpha():
                break
            # "ABC-Technik" for code "ABC": the code is part of a hyphenated compound
            if glued and rest[0] in "-–—":
                break
            n = rest.lstrip()
            break
        if not c.startswith(squashed):
            break
    return n


def clean_name(code, name, names=(), doubts=None):
    """`names`: the names of all rows; one that is there without the type word is a name of its own.
    `doubts` collects (doubt, word before the type word, read as an adjective, other name)."""
    return without_types(without_code(code, name), names, doubts)


def is_no_name(rest, names):
    """Whether a name without its type word, `rest`, ends in the middle: in "1." ("1. Praktikum"),
    in "mit:" or in a list of type words ("mit Vorlesung, Übung"). Then the type word stays."""
    cut = SEPARATOR.sub("", rest)
    if not cut:
        return False
    last = cut.split()[-1]
    if not re.search(r"[^\W\d_]", cut) or re.fullmatch(r"\d+\.", last):
        return True
    if cut == rest:
        return False
    listed = rest[-1] in ",/" and without_types(cut, names).split()[-1:]
    return last.lower() in LINKS or bool(listed) and listed[0] in TYPE_WORDS


def without_types(n, names=(), doubts=None):
    changed = True
    while changed:
        changed = False
        for t in TYPE_WORDS:
            if n.endswith(" " + t) or n == t:
                printed = n[: -len(t)].rstrip()
                if is_no_name(printed, names):
                    break
                rest = SEPARATOR.sub("", printed)
                words = rest.split() or [""]
                noun = rest in names or rest != printed  # nothing before a separator describes the type word
                adjective, doubt = (False, 0) if noun else is_adjective(words, t)
                if doubt and doubts is not None:
                    doubts.append((doubt, words[-1], adjective, rest if adjective else n))
                if adjective:
                    break
                n = rest
                changed = True
    return n


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("--outdir", default=".")
    args = ap.parse_args()
    if not shutil.which("pdftotext"):
        print("pdftotext missing: install poppler-utils and run again")
        return 3

    rows, meta, issues, tables = [], {}, [], []
    for page, words in enumerate(pages(args.pdf), 1):
        head = header(words)
        if len(head) < 3:
            if words:
                print(
                    "Page without the header 'Fachkürzel Typ Fach'; layout differs. Work by hand."
                )
                return 1
            continue
        # column boundaries: halfway between the code and type headers; a little right of the type header
        x_type = (head["Fachkürzel"][3] + head["Typ"][1]) / 2
        x_name = head["Typ"][3] + 15
        y_top = max(w[2] for w in head.values()) + 5
        text = " ".join(w[0] for w in words)
        m = re.search(r"Fakultät:\s*(\S+)", text)
        if m:
            meta["faculty"] = m.group(1)
        m = re.search(r"\b(wi|so|ws|ss)\s*(\d{2})(?:/(\d{2}))?", text, re.I)
        if m:
            meta["semester"] = m.group(0)
        # the "wi26/27 Stand ..." line sits above the header
        footer_y = footer(words, y_top, x_type, x_name)
        lines = lines_of(w for w in words if y_top < w[2] < footer_y - 2)
        tables.append(
            {"page": page, "lines": lines, "columns": (x_type, x_name), "y_top": y_top}
        )

    footers = OrderedDict()
    for page, text, stays, sure in cut_footers(tables):
        if not stays:
            footers[text] = True
        if not sure:
            issues.append(
                f"p.{page}: {text!r} below the table was "
                + (
                    "read as a row or the end of a name, but can be a page footer; take it out if it is"
                    if stays
                    else "left out as a page footer; if it is a row or the end of a name, add it by hand"
                )
            )
    if footers:
        issues.append(f"INFO text below the tables left out as page footers: {list(footers)}")

    for t in tables:
        x_type, x_name = t["columns"]
        current = None
        for text_, x0, y0, *_ in reading_order(t, issues):
            if x0 < x_type:
                current = {"code": text_, "type": "", "name": [], "y": y0, "ly": None}
                rows.append(current)
            elif current is None:
                issues.append(f"text before the first code on a page: {text_!r}")
            elif x0 < x_name and abs(y0 - current["y"]) < 3 and not current["name"]:
                current["type"] += text_
            else:
                # wrapped names: join a line ending in "-" without a space ("Beispiel-" + "Fach")
                if (
                    current["name"]
                    and current["ly"] is not None
                    and abs(y0 - current["ly"]) > 3
                    and current["name"][-1].endswith("-")
                    and current["name"][-1] != "-"  # a dash: "Beispielfach -" / "Praktikum"
                    and text_.lower() not in JOIN_WORDS
                ):
                    current["name"][-1] += text_
                else:
                    current["name"].append(text_)
                current["ly"] = y0

    if not rows:
        print("No rows found; layout differs. Work by hand.")
        return 1

    for r in rows:
        r["raw"] = " ".join(r["name"])
    names = {without_code(r["code"], r["raw"]) for r in rows}
    # "Anzeige Praktikum" tells that "Anzeige" is a noun, so "Anzeige Übung" is no name either
    for r in rows:
        doubts = []
        name = clean_name(r["code"], r["raw"], (), doubts)
        names |= set() if doubts else {name}
    by_code = OrderedDict()
    for r in rows:
        r["doubts"] = []
        r["clean"] = clean_name(r["code"], r["raw"], names, r["doubts"])
        by_code.setdefault(r["code"], []).append(r)

    lower = {}
    for code in by_code:
        lower.setdefault(code.lower(), []).append(code)
    for variants in lower.values():
        if len(variants) > 1:
            issues.append(
                f"codes differing only in letter case: {variants} "
                "(one entry, spelled like the first; ask only if their names differ)"
            )

    subjects = []
    for code, rs in by_code.items():
        names = OrderedDict((r["clean"], r) for r in rs)
        su = OrderedDict((r["clean"], r) for r in rs if "SU" in r["type"].split("/"))
        chosen = None
        if len(names) == 1:
            chosen = next(iter(names))
        elif len(su) == 1:
            chosen = next(iter(su))
            issues.append(
                f"INFO {code}: rows differ, used the SU row: "
                + " | ".join(f"{r['type']}: {r['raw']!r}" for r in rs)
            )
        else:
            issues.append(
                f"{code}: rows name different subjects, no single SU row to prefer: "
                + " | ".join(f"{r['type']}: {r['raw']!r}" for r in rs)
            )
            chosen = next(iter(su or names))
        doubts = [r["doubts"] for r in rs if r["clean"] == chosen]
        if all(doubts):
            doubt, word, adjective, other = doubts[0][-1]
            issues.append(
                f"{'INFO ' if doubt == 1 else ''}{code}: name {chosen!r} or {other!r}? {word!r} was read "
                f"as {'an adjective' if adjective else 'a noun'}{'' if doubt == 1 else '; decide by the word'}"
            )
        if not chosen:
            # decided rule: keep the name as printed ("MODX Praktikum")
            chosen = " ".join(rs[0]["raw"].split())
            issues.append(
                f"INFO {code}: name empty after cleaning, kept as printed: {chosen!r}"
                if chosen
                else f"{code}: no name found beside this code; look at the page"
            )
        else:
            first = chosen.split()[0]
            if (
                first != chosen
                and first != code
                and bare(first).startswith(bare(code)[:3])
                and re.search(r"\d", first)
                # "3D-Muster" for code "3D": a word, unlike the code "MOD2-NZ"
                and not re.search(r"-\w*[a-zäöüß]{2}", first)
            ):
                # decided rule: drop the other code ("mMOD5/2B Beispielfach B" -> "Beispielfach B")
                old, chosen = chosen, re.sub(r"^\s*([-–—:|/,+]\s+)*", "", chosen[len(first) :])
                issues.append(
                    f"INFO {code}: name started with a different code {first!r}, dropped it: {old!r} -> {chosen!r}"
                )
        types = list(OrderedDict.fromkeys(r["type"] for r in rs if r["type"]))
        subjects.append({"code": code, "de": chosen or "", "types": types})
        print(
            f"{code:14} {chosen!r:60} <- "
            + " | ".join(f"{r['type']}: {r['raw']}" for r in rs)
        )

    # completeness: recount codes from the plain text layout, independent of the column logic
    layout = subprocess.run(
        ["pdftotext", "-enc", "UTF-8", "-layout", str(args.pdf), "-"],
        capture_output=True,
        encoding="utf-8",
    ).stdout
    raw_codes = OrderedDict()
    left_out = {norm(text) for text in footers}
    for line in layout.splitlines():
        if norm(line) in left_out:
            continue
        # the type column is followed by 2+ spaces, and so is a code with a space in it ("MOD 2")
        m = re.match(rf"^\s*(\S+(?: \S+)+(?=  )|\S+)\s+{TYPE}\s{{2,}}\S", line)
        if m and m.group(1) not in ("Fachkürzel",):
            raw_codes[m.group(1)] = True
    missing = [c for c in raw_codes if c not in by_code]
    extra = [c for c in by_code if c not in raw_codes]
    print(
        f"\ncompleteness check: {len(raw_codes)} codes in the plain text, {len(by_code)} parsed"
    )
    if missing:
        issues.append(
            f"COMPLETENESS: codes in the PDF text but not parsed: {missing} (add them by hand)"
        )
    if extra:
        issues.append(
            f"INFO parsed codes not found by the plain-text recount (check them in the PDF): {extra}"
        )
    m = re.search(r"Stand\s+(\d{1,2}\.\d{1,2}\.\d{4})", layout)
    if m:
        meta["stand"] = m.group(1)

    fac = meta.get("faculty", "faculty")
    out = Path(args.outdir)
    out.mkdir(parents=True, exist_ok=True)
    # the faculty comes from the PDF: only what a file name may hold on Windows too
    slug = re.sub(r'[<>:"/\\|?*\x00-\x1f\x7f]+', "-", fac)
    path = out / f"list_{slug}.json"
    path.write_text(
        json.dumps(
            {
                "faculty": fac,
                "semester": meta.get("semester"),
                "stand": meta.get("stand"),
                "entries": subjects,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(
        f"\n{len(rows)} rows, {len(subjects)} codes; faculty {fac!r}, semester {meta.get('semester')!r}"
    )
    print(f"wrote {path} (working file: match it against the handbook next)")
    real = [i for i in issues if not i.startswith("INFO ")]
    if issues:
        print("\nISSUES:")
        for i in issues:
            print(" -", i)
    return 2 if real else 0


if __name__ == "__main__":
    sys.exit(main())
