#!/usr/bin/env python3
"""Read the codes and German names from an official faculty abbreviation list
("Abkürzungen" / Abkürzungsverzeichnis: columns Fachkürzel | Typ | Fach).
This is step 1 of the degree task.

Usage:
    python3 degree/parse_list.py <list.pdf> [--outdir DIR]

What it does (rules: instructions.md in this folder, step 1):
  1. Reads word positions (pdftotext -bbox) and finds the three columns from
     the header line "Fachkürzel Typ Fach" on each page. A page without text
     (a scan) is a COMPLETENESS issue, as are columns right of the names (a
     second table?), which are not read.
  2. Rebuilds rows: a line with text in the code column starts a new row, all of
     that text is its code ("MOD 2"; an issue where it can be two), and so does
     one with a type and a name below a code printed once for several rows (an
     issue where the name differs); name words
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
from pathlib import Path
from statistics import median

sys.dont_write_bytecode = True  # no cache file in the skill's folder
from parse_studyplan import (  # noqa: E402
    FORBIDDEN_NAME, JOIN_WORDS, ask_about_signs, join_name, lines_above, plain, text_of, without_text, words_by_page
)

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

WORD = re.compile(r"(-\w*|[A-ZÄÖÜ])[a-zäöüß]{2}")  # in a code only where codes look like that: "Mod2"

HEADER = ("Fachkürzel", "Typ", "Fach")

# Any short type token (not only the known SU/Pr/Ue/...): a type this script has
# never seen still makes a row.
TYPE = r"[A-ZÄÖÜ][A-Za-zÄÖÜäöü]{0,3}(?:/[A-ZÄÖÜ][A-Za-zÄÖÜäöü]{0,3})*"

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


def header(words):
    """The three header words, taken from the one line that holds them all:
    "Typ" and "Fach" can stand in a subject name too."""
    for start in words:
        if start["t"] == HEADER[0]:
            line = [w for w in words if abs(w["y"] - start["y"]) < 3 and w["x0"] >= start["x0"]]
            line.sort(key=lambda w: w["x0"], reverse=True)  # of two "Fach" the left one counts
            head = {w["t"]: w for w in line if w["t"] in HEADER}
            if len(head) == len(HEADER):
                return head
    return {w["t"]: w for w in words if w["t"] in HEADER}


def further_columns(words, name):
    """The header words right of the names' column; `name`: its header."""
    line = [w for w in words if abs(w["y"] - name["y"]) < 3 and w["x0"] >= name["x0"]]
    line.sort(key=lambda w: w["x0"])
    at = next((i for i, (a, b) in enumerate(zip(line, line[1:]), 1) if not is_text([a, b])), len(line))
    return line[at:]


def lines_of(words):
    """The words line by line from top to bottom, each line from left to right."""
    lines = []
    for w in sorted(words, key=lambda w: w["y"]):
        if lines and w["y"] - lines[-1][0]["y"] < 3:
            lines[-1].append(w)
        else:
            lines.append([w])
    return [sorted(line, key=lambda w: w["x0"]) for line in lines]


def is_text(line):
    """Whether a line is running text: no gap between two words as wide as between columns."""
    return all(b["x0"] - a["x1"] < 0.6 * a["h"] for a, b in zip(line, line[1:]))


def type_in(line, x_type, x_name):
    return "".join(w["t"] for w in line if x_type <= w["x0"] < x_name)


def is_row(line, x_type, x_name, code_words=1):
    # a code is one word; "Fakultät: xyz" and "Stand 15.09.2026" are two
    code = [w for w in line if w["x0"] < x_type]
    return 1 <= len(code) <= code_words and re.fullmatch(TYPE, type_in(line, x_type, x_name))


def is_further_row(line, x_type, x_name):
    """Whether a line has a type and a name, but no code: its code is printed once for several rows."""
    return line[0]["x0"] >= x_type and line[-1]["x0"] >= x_name and re.fullmatch(TYPE, type_in(line, x_type, x_name))


def is_code(word):
    """Whether a word can be a code, unlike "Technik", "Stand" or a page number."""
    return re.search(r"\d|[A-ZÄÖÜ]{2}", word) and re.search(r"[^\W\d]", word)


def footer(words, y_top, x_type, x_name):
    """Where the page footer ("Seite N Fakultät: ...") starts. "Seite" in the name
    column can be a name: there it needs a number after it and no row beside or below it."""
    below = [w for w in words if w["y"] > y_top]
    last_row = max((l[0]["y"] for l in lines_of(below) if is_row(l, x_type, x_name)), default=y_top)
    left, right = [], []
    for word in below:
        if word["t"] != "Seite":
            continue
        if word["x0"] < x_name:
            left.append(word["y"])
        elif word["y"] > last_row + 3 and any(
            w["x0"] > word["x0"] and abs(w["y"] - word["y"]) < 3 and re.search(r"\d", w["t"]) for w in below
        ):
            right.append(word["y"])
    return min(left, default=max(right, default=1e9))


def cut_footers(tables):
    """Take page footers without the word "Seite" out of the lines of `tables` (one per page).
    Only the lines below the last row with a type are looked at. Yields (page, text, whether it
    stays in the table, whether that is sure)."""
    heights = [w["h"] for t in tables for line in t["lines"] for w in line]
    two_lines = 2 * median(heights) if heights else 0
    edges, rows_apart, lines_apart = set(), [], []

    def codes(t, line):
        return [w["t"] for w in line if w["x0"] < t["columns"][0]]

    def name_x(t, line):
        return next((w["x0"] for w in line if w["x0"] >= t["columns"][1]), None)

    def aligned(t, line, set_in=3):
        """Whether a line has a name that starts where names do."""
        x = name_x(t, line)
        return x is not None and any(-3 < x - edge < set_in for edge in edges)

    for t in tables:
        for above, line in zip([None, *t["lines"]], t["lines"]):
            if is_row(line, *t["columns"]) and is_code(line[0]["t"]):
                edges.add(name_x(t, line))
                rows_apart += [line[0]["y"] - above[0]["y"]] if above else []
            elif above and not codes(t, line) and not is_further_row(line, *t["columns"]):
                lines_apart.append(line[0]["y"] - above[0]["y"])
    edges.discard(None)
    if not edges:
        return
    row = median(rows_apart) if rows_apart else two_lines
    wrap = 1.3 * max((d for d in lines_apart if d <= two_lines), default=row)

    def is_far(gap):
        return gap > max(1.5 * row, two_lines)

    def same(a, b):
        """Whether two lines stand at one height and differ in numbers only, as a footer does."""
        a_text, b_text = ([re.search(r"[^\W\d]", w["t"]) and w["t"] for w in line] for line in (a, b))
        return abs(a[0]["y"] - b[0]["y"]) < 2 and a_text == b_text

    def below(t, footers=()):
        """(line, far from the table, stays in it, sure) for the lines below the last row."""
        lines, columns = t["lines"], t["columns"]
        last = -1
        for i, line in enumerate(lines):
            # a code printed as two words ("ABC 1") makes a row too, if its name stands like the others
            row_like = is_row(line, *columns) or is_row(line, *columns, 9) and aligned(t, line)
            if row_like and not any(same(line, f) for f in footers):
                gap = line[0]["y"] - (lines[i - 1][0]["y"] if i else t["y_top"])
                if is_code(codes(t, line)[0]) or not is_far(gap):
                    last = i
        y = lines[last][0]["y"] if last >= 0 else t["y_top"]
        for line in lines[last + 1 :]:
            code, gap = codes(t, line), line[0]["y"] - y
            far, like_code = is_far(gap), len(code) == 1 and is_code(code[0])
            typed, named = is_row(line, *columns), aligned(t, line)
            if not like_code and any(same(line, f) for f in footers):
                stays, sure = False, True
            elif not code:  # a wrapped line can be set in a little
                stays, sure = not far, far or aligned(t, line, 20) and (
                    gap <= wrap or is_further_row(line, *columns)
                )
            elif like_code or typed or named and not is_text(line):
                stays, sure = True, len(code) == 1 and not far or like_code and (typed or named)
            else:
                stays, sure = False, far
            yield line, far, stays, sure
            if stays and (sure or not far):
                y = line[0]["y"]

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
                yield t["page"], text_of(line), stays, sure


def one_code(words, page, issues):
    """The words of one line in the code column as one code: "MOD 2"."""
    code = text_of(words)
    if not is_text(words) or sum(bool(re.search(r"\d", w["t"])) for w in words) > 1 or re.search(r"[,;]| \W", code):
        issues.append(
            f"p.{page}: {code!r} was read as one code, but can be several, or a code and something else; "
            "look at the page"
        )
    return code


def read_rows(t, issues):
    """The rows of a table: code, type and name as printed. In vertically centred cells a name
    starts above its code. A line nearer to the code below it than to the text above, but not
    surely part of that code's name, stays above and is an issue."""
    lines, (x_type, x_name) = t["lines"], t["columns"]
    part = [{"y": line[0]["y"], "name": text_of(line)} for line in lines]
    printed = {}  # of every row: the line that holds its code
    for i, (e, line) in enumerate(zip(part, lines)):
        if line[0]["x0"] < x_type:
            printed[i] = i
            e |= {"id": line[0]["t"], "name": any(w["x0"] >= x_name for w in line)}
        elif printed and is_further_row(line, x_type, x_name):
            printed[i] = max(printed.values())
            e |= {"id": part[printed[i]]["id"], "name": True}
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
    starts = [i - k for i, k in above.items()] + [len(lines)]
    rows = []
    for (i, k), end in zip(above.items(), starts[1:]):
        further = printed[i] != i
        code = (
            rows[-1]["code"] if further else one_code([w for w in lines[i] if w["x0"] < x_type], t["page"], issues)
        )
        name, y, typ = "", 0, type_in(lines[i], x_type, x_name)
        named = [w for w in lines[i] if w["x0"] >= x_name]
        for line in filter(None, [*lines[i - k : i], named, *lines[i + 1 : end]]):
            more = type_in(line, x_type, x_name)
            if line is not named and line[0]["x0"] >= x_type and line[-1]["x0"] < x_name and re.fullmatch(TYPE, more):
                typ = f"{typ.rstrip('/')}/{more}".lstrip("/")  # a further type of the same name
                continue
            # text that is hardly lower goes on in the same line, where a hyphen divides no word
            lower = not name or abs(line[0]["y"] - y) > 3
            name = join_name(name, text_of(line)) if lower else f"{name} {text_of(line)}"
            y = line[-1]["y"]
        rows.append({"code": code, "type": typ, "raw": name, "page": t["page"], "further": further})
        # where cells are centred, equal distances tell nothing
        below = i + 1 < len(part) and "id" not in part[i + 1]
        if nearer.get(i, -2) > (-1 if centred and below else 1):
            issues.append(
                f"p.{t['page']}: {part[i - 1]['name']!r} was read as the end of the name above "
                f"{part[i]['id']!r}, but can be the start of that code's name; look at the page"
            )
    for w in sum(lines[: starts[0]], []):
        issues.append(f"text before the first code on a page: {w['t']!r}")
    return rows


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
            # "MOD10/2 Beispiel..." for code "MOD1", "MOD2.10" for "MOD2", "ELT2-Labor" for "ELT": a longer code or word
            if glued and re.match(r"\.?\d", rest):
                break
            # "Technik" for code "TEC": letters glued to letters are one word, not a code repetition
            if glued and code[-1].isalpha() and rest[0].isalpha():
                break
            # "ABC-Technik" for code "ABC": the code is part of a hyphenated compound
            if glued and rest[0] in "-–—":
                break
            # "ABC für Beispiele", "ABC 1", "ABC (Einführung)": the rest is no name of its own
            first = next(iter(rest.split()), "")
            if first and (first.islower() or first[0] in "([" or not re.search(r"[^\W\d]", first)):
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


def chosen_name(code, rows, issues):
    """The German name of a code, whose rows can differ."""
    names = {r["clean"]: r for r in rows}
    su = {r["clean"]: r for r in rows if "SU" in r["type"].split("/")}
    chosen = next(iter(su or names))
    if len(names) > 1:
        issues.append(
            (f"INFO {code}: rows differ, used the SU row: " if len(su) == 1
             else f"{code}: rows name different subjects, no single SU row to prefer: ")
            + " | ".join(f"{r['type']}: {r['raw']!r}" for r in rows)
        )
    doubts = [r["doubts"] for r in rows if r["clean"] == chosen]
    if all(doubts):
        doubt, word, adjective, other = doubts[0][-1]
        issues.append(
            f"{'INFO ' if doubt == 1 else ''}{code}: name {chosen!r} or {other!r}? {word!r} was read "
            f"as {'an adjective' if adjective else 'a noun'}{'' if doubt == 1 else '; decide by the word'}"
        )
    if not chosen:
        # decided rule: keep the name as printed ("MODX Praktikum")
        printed = " ".join(rows[0]["raw"].split())
        issues.append(
            f"INFO {code}: name empty after cleaning, kept as printed: {printed!r}"
            if printed
            else f"{code}: no name found beside this code; look at the page"
        )
        return printed
    first = chosen.split()[0]
    if (
        first != chosen
        and first != code
        and bare(first).startswith(bare(code)[:3])
        and re.search(r"\d", first)
        # "3D-Muster" for code "3D", "Muster4.0" for "MUST": a word, unlike the codes "MOD2-NZ" and "101xyz"
        and (WORD.search(code) or not WORD.search(first))
    ):
        # decided rule: drop the other code ("mMOD5/2B Beispielfach B" -> "Beispielfach B")
        rest = re.sub(r"^\s*([-–—:|/,+]\s+)*", "", chosen[len(first) :])
        issues.append(
            f"INFO {code}: name started with a different code {first!r}, dropped it: {chosen!r} -> {rest!r}"
        )
        return rest
    return chosen


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("--outdir", default=".")
    args = ap.parse_args()
    if not shutil.which("pdftotext"):
        print("pdftotext missing: install poppler-utils and run again")
        return 3

    meta, issues, tables = {}, [], []
    for page, words in words_by_page(args.pdf):
        if not words:
            issues.append(without_text([page]))
            continue
        head = header(words)
        if len(head) < 3:
            print(
                "Page without the header 'Fachkürzel Typ Fach'; layout differs. Work by hand."
            )
            return 1
        # column boundaries: halfway between the code and type headers; a little right of the type header
        x_type = (head["Fachkürzel"]["x1"] + head["Typ"]["x0"]) / 2
        x_name = head["Typ"]["x1"] + 15
        y_top = max(w["y"] for w in head.values()) + 5
        text = text_of(words)
        m = re.search(r"Fakultät:\s*(\S+)", text)
        if m:
            meta["faculty"] = m.group(1)
        m = re.search(r"\b(wi|so|ws|ss)\s*(\d{2})(?:/(\d{2}))?", text, re.I)
        if m:
            meta["semester"] = m.group(0)
        # the "wi26/27 Stand ..." line sits above the header
        footer_y = footer(words, y_top, x_type, x_name)
        further = further_columns(words, head["Fach"])
        if further:
            issues.append(
                f"COMPLETENESS p.{page}: columns right of the names were not read: {text_of(further)!r}; if they hold "
                "codes, add them by hand, and check that no name ends too early"
            )
            words = [w for w in words if w["x0"] < further[0]["x0"] - 2]
        lines = lines_of(w for w in words if y_top < w["y"] < footer_y - 2)
        tables.append(
            {"page": page, "lines": lines, "columns": (x_type, x_name), "y_top": y_top}
        )

    footers = {}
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

    rows = [row for t in tables for row in read_rows(t, issues)]
    if not rows:
        print("No rows found; layout differs. Work by hand.")
        return 1

    names = {without_code(r["code"], r["raw"]) for r in rows}
    # "Anzeige Praktikum" tells that "Anzeige" is a noun, so "Anzeige Übung" is no name either
    for r in rows:
        doubts = []
        name = clean_name(r["code"], r["raw"], (), doubts)
        names |= set() if doubts else {name}
    by_code = {}
    for r in rows:
        r["doubts"] = []
        r["clean"] = clean_name(r["code"], r["raw"], names, r["doubts"])
        by_code.setdefault(r["code"], []).append(r)
        if r["further"] and r["clean"] != by_code[r["code"]][0]["clean"]:
            issues.append(
                f"p.{r['page']}: {r['type']} {r['raw']!r} has no code beside it and was read as a further row of "
                f"{r['code']}; look at the page, it can belong to the next code"
            )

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
        name = chosen_name(code, rs, issues)
        types = list(dict.fromkeys(r["type"] for r in rs if r["type"]))
        subjects.append({"code": code, "de": name, "types": types})
        print(
            f"{code:14} {name!r:60} <- "
            + " | ".join(f"{r['type']}: {r['raw']}" for r in rs)
        )

    ask_about_signs([s[key] for s in subjects for key in ("code", "de")], issues)

    # completeness: recount codes from the plain text layout, independent of the column logic
    layout = subprocess.run(
        ["pdftotext", "-enc", "UTF-8", "-layout", str(args.pdf), "-"],
        capture_output=True,
        encoding="utf-8",
    ).stdout
    raw_codes = {}
    left_out = {norm(text) for text in footers}
    for line in plain(layout).splitlines():
        if norm(line) in left_out:
            continue
        # the type column is followed by 2+ spaces, and so is a code with a space in it ("MOD 2")
        m = re.match(rf"^\s*(\S+(?: \S+)+(?=  )|\S+)\s+{TYPE}\s{{2,}}\S", line)
        if m and m.group(1) != HEADER[0]:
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
    path = out / f"list_{FORBIDDEN_NAME.sub('-', fac)}.json"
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
