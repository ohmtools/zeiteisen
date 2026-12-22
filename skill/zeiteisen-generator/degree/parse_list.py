#!/usr/bin/env python3
"""Read the codes and German names from an official faculty abbreviation list
("Abkürzungen" / Abkürzungsverzeichnis: columns Fachkürzel | Typ | Fach).
This is step 1 of the degree task.

Usage:
    python3 degree/parse_list.py <list.pdf> [--outdir DIR]

What it does (rules: instructions.md in this folder, step 1):
  1. Reads word positions (pdftotext -bbox) and finds the three columns from
     the header line "Fachkürzel Typ Fach" on each page.
  2. Rebuilds rows: a word in the code column starts a new row; name words
     below it (wrapped names) belong to the same row. Page headers and
     footers are skipped; a footer without the word "Seite" is told by its
     place, and is an issue where it stands as near as a row.
  3. Groups rows by code (exact spelling), cleans each name (drops a leading
     repetition of the code, drops trailing course-type words such as
     "Praktikum" / "Übung", but not after an adjective; an issue where the
     word before can be a noun too), and picks one German name per code.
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
from xml.etree import ElementTree as ET

# The endings of an adjective before a course-type word, each with the words it needs right before
# it: "Begleitendes Seminar" stands alone, "Begleitender Übung" only after "mit" and the like.
WITH = r"mit|in|zu|von|bei|aus|nach|inkl\."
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

ADJECTIVE = re.compile(r"(isch|lich|ig|iert|andt|ell|al|iv|är|end)(e[mnrs]?)$")
# Endings nouns have as often: "Propeller", "Signale", "Legende", and in these forms more often
NOUN_TOO = ("ell", "al", "iv", "är", "end")
NOUN = re.compile(r"((ell|al|iv|är)en?|ender)$")

HEADER = ("Fachkürzel", "Typ", "Fach")

# Any short type token (not only the known SU/Pr/Ue/...): a type this script has
# never seen still makes a row.
TYPE = r"[A-ZÄÖÜ][A-Za-zÄÖÜäöü]{0,3}(?:/[A-ZÄÖÜ][A-Za-zÄÖÜäöü]{0,3})*"

# "Beispiel-" / "und Musterkunde": the hyphen is part of the name, a space follows
JOIN_WORDS = ("und", "u.", "oder", "bzw.", "sowie", "&")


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
    # "Abkürzungsverzeichnis WS 26/27" can stand like a code, its type and its name
    running = len(line) > 2 and is_text(line)
    return 1 <= len(code) <= code_words and re.fullmatch(TYPE, typ) and not running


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
    """Take the text below each page's table out of its lines: a page footer without the word
    "Seite". Below the last row with a type only its wrapped name and rows without a type belong
    to the table, at the distances and the left edges found above it. Yields (page, text, whether
    it can still be a part of the table)."""
    edges, rows_apart, lines_apart = set(), [], []

    def aligned(t, line, set_in=3):
        """Whether a line has a name that starts where names do."""
        x = next((w[1] for w in line if w[1] >= t["x_name"]), None)
        return x is not None and any(-3 < x - edge < set_in for edge in edges)

    def bare_row(t, line):
        codes = [w for w in line if w[1] < t["x_type"]]
        return len(codes) == 1 and not is_text(line) and aligned(t, line)

    for t in tables:
        columns = t["x_type"], t["x_name"]
        rows = [i for i, line in enumerate(t["lines"]) if is_row(line, *columns)]
        table = t["lines"][rows[0] : rows[-1] + 1] if rows else []
        named = [line for line in table if line[-1][1] >= t["x_name"]]
        edges |= {next(w[1] for w in line if w[1] >= t["x_name"]) for line in named}
        for above, line in zip(table, table[1:]):
            if line[0][1] < t["x_type"]:
                rows_apart.append(line[0][2] - above[0][2])
        for above, line in zip(named, named[1:]):
            if line[0][1] >= t["x_type"]:
                lines_apart.append(line[0][2] - above[0][2])
    if not edges:
        return
    for t in tables:
        # a code printed as two words ("ABC 1") makes a row too, if its name stands like the others
        columns = t["x_type"], t["x_name"]
        t["last"] = max(
            (
                i
                for i, line in enumerate(t["lines"])
                if is_row(line, *columns) or is_row(line, *columns, 9) and aligned(t, line)
            ),
            default=-1,
        )

    def table_end(t, footers=()):
        """The index of the first line below the table, whether it is as near as a row."""
        y = t["lines"][t["last"]][0][2] if t["last"] >= 0 else t["y_top"]
        for i, line in enumerate(t["lines"][t["last"] + 1 :], t["last"] + 1):
            gap, two_lines = line[0][2] - y, 2 * (line[0][4] - line[0][2])
            near = gap <= 1.5 * max(rows_apart, default=two_lines)
            wrap = min(two_lines, 1.3 * max(lines_apart or rows_apart or [two_lines]))
            if any(abs(line[0][2] - f) < 2 for f in footers):
                return i, False
            if line[0][1] < t["x_type"]:
                fits = near and bare_row(t, line)
            else:  # a wrapped line can be set in a little
                fits = gap <= wrap and line[0][1] >= t["x_name"] and aligned(t, line, 20)
            if not fits:
                return i, near
            y = line[0][2]
        return len(t["lines"]), True

    # a footer stands at one height on every page, also right below a full table
    ends = [(t, *table_end(t)) for t in tables]
    footers = [t["lines"][i][0][2] for t, i, near in ends if not near]
    for t in tables:
        i, near = table_end(t, footers)
        below = t["lines"][i:]
        del t["lines"][i:]
        if below:
            text = " / ".join(" ".join(w[0] for w in line) for line in below)
            yield t["page"], text, near or any(bare_row(t, line) for line in below)


def bare(code):
    """A code without a leading lower-case mark (`mMOD1` = `MOD1`), for comparing."""
    return re.sub(r"^[a-z](?=[A-Z][A-Z\d]|\d{3})", "", code).lower()


def norm(s):
    return re.sub(r"\s+", "", s).lower()


def is_adjective(words, type_word):
    """Whether the last of `words`, the one before `type_word`, is an adjective, so that the type
    word belongs to the name, and the doubt about it: 0 none, 1 there are exceptions, 2 the word
    can as well be the other ("Begleitende Übung", "Legende Übung")."""
    word, forms = words[-1], TYPE_WORDS[type_word]
    if re.search(r"(w|wochen)endes?$", word, re.IGNORECASE):
        return False, 0
    m = ADJECTIVE.search(word)
    if not m:
        # "Freies Praktikum": nothing but -es words is no name of its own. "Freie Übung" is none
        # either, but "Beispielreihe Übung" looks the same
        alone = next(iter(forms))
        if len(type_word) > 2 and all(w.endswith(alone) for w in words):
            return (True, 0) if alone == "es" else (False, 1)
        return False, 0
    suffix, ending = m.groups()
    if word[0].islower():
        return ending in forms or not NOUN.search(word), 0
    if ending in forms and ending in ("es", "em"):
        return True, 0
    before = forms.get(ending)
    if before == "" or before and re.search(
        rf"\b({before})( \S+{ending}| und)*$", " ".join(words[:-1]), re.IGNORECASE
    ):
        return not NOUN.search(word), 2 if suffix in NOUN_TOO else 1
    if suffix in ("isch", "lich", "ig") or ending == "es":
        return True, 2
    return False, 0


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
            glued = rest[:1] not in ("", " ")
            # "mMOD5/2B Beispiel..." for code "mMOD5/2": the glued "B" belongs to another code; keep
            if glued and len(rest.split()[0]) <= 2:
                break
            # "Technik" for code "TEC": letters glued to letters are one word, not a code repetition
            if glued and code[-1].isalpha() and rest[0].isalpha():
                break
            # "ABC-Technik" for code "ABC": the code is part of a hyphenated compound
            if glued and rest[0] == "-":
                break
            n = rest.lstrip()
            break
        if not c.startswith(squashed):
            break
    return n


def clean_name(code, name, names=(), doubts=None):
    """`names`: the names of all rows; one that is there without the type word is a name of its own.
    `doubts` collects (doubt, word before the type word, read as an adjective, other name)."""
    n = without_code(code, name)
    changed = True
    while changed:
        changed = False
        for t in TYPE_WORDS:
            if n.endswith(" " + t) or n == t:
                rest = n[: -len(t)].rstrip()
                words = rest.split() or [""]
                adjective, doubt = (False, 0) if rest in names else is_adjective(words, t)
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
            {"page": page, "lines": lines, "x_type": x_type, "x_name": x_name, "y_top": y_top}
        )

    footers = OrderedDict()
    for page, text, near in cut_footers(tables):
        if near:
            issues.append(
                f"p.{page}: text right below the table was taken for the page footer: {text!r}; "
                "if it is a row or the end of a name, add it by hand"
            )
        else:
            footers[text] = True
    if footers:
        issues.append(f"INFO text below the tables left out as page footers: {list(footers)}")

    for t in tables:
        x_type, x_name = t["x_type"], t["x_name"]
        body = sorted((w for l in t["lines"] for w in l), key=lambda w: (round(w[2]), w[1]))
        current = None
        for text_, x0, y0, *_ in body:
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
                f"as {'an adjective' if adjective else 'a noun'}; decide by the word"
            )
        if not chosen:
            # decided rule: keep the name as printed ("MODX Praktikum")
            chosen = " ".join(rs[0]["raw"].split())
            issues.append(
                f"INFO {code}: name empty after cleaning, kept as printed: {chosen!r}"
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
                old, chosen = chosen, chosen[len(first) :].strip()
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
    for line in layout.splitlines():
        # the type column is followed by 2+ spaces
        m = re.match(rf"^\s*(\S+)\s+{TYPE}\s{{2,}}\S", line)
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
