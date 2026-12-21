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
     footers are skipped.
  3. Groups rows by code (exact spelling), cleans each name (drops a leading
     repetition of the code, drops trailing course-type words such as
     "Praktikum" / "Übung"), and picks one German name per code.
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

# Course-type words that are not part of the subject name (checked at the end of a name).
TYPE_WORDS = (
    "Praktikum",
    "Pr",
    "Übung",
    "Übungen",
    "Uebung",
    "Ue",
    "Seminar",
    "Vorlesung",
    "SU",
)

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


def footer(words, y_top, x_type, x_name):
    """Where the page footer ("Seite N Fakultät: ...") starts. "Seite" in the name
    column can be a name: there it needs a number after it and no row beside or below it."""

    def line_at(y):
        return [w for w in words if abs(w[2] - y) < 3]

    def is_row(y):
        # a code is one word; "Fakultät: xyz" and "Stand 15.09.2026" are two
        code = [w for w in line_at(y) if w[1] < x_type]
        typ = "".join(w[0] for w in line_at(y) if x_type <= w[1] < x_name)
        return len(code) == 1 and re.fullmatch(TYPE, typ)

    below = [w for w in words if w[2] > y_top]
    last_row = max((w[2] for w in below if w[1] < x_type and is_row(w[2])), default=y_top)
    left, right = [], []
    for word, x0, y0, _ in below:
        if word != "Seite":
            continue
        if x0 < x_name:
            left.append(y0)
        elif y0 > last_row + 3 and any(
            w[1] > x0 and re.search(r"\d", w[0]) for w in line_at(y0)
        ):
            right.append(y0)
    return min(left, default=max(right, default=1e9))


def bare(code):
    """A code without a leading lower-case mark (`mMOD1` = `MOD1`), for comparing."""
    return re.sub(r"^[a-z](?=[A-Z][A-Z\d]|\d{3})", "", code).lower()


def norm(s):
    return re.sub(r"\s+", "", s).lower()


def is_participle(word, type_word):
    """Whether `word`, the one before `type_word`, is an adjective such as "begleitend",
    "integriert" or "angewandt". A noun can end like one ("Beispielkalender Seminar"), so with
    a capital the ending must fit the type word; written small, "mit begleitender Übung" does."""
    neuter = type_word in ("Praktikum", "Pr", "Seminar")
    endings = "es" if neuter else "e"
    if word[:1].islower():
        endings += "|en" if neuter else "|en|er"
    # "Beispielwende" and "Wochenende" fit "Übung", but are nouns
    return bool(re.search(rf"(end|iert|andt)({endings})$", word)) and not re.search(
        r"(w|wochen)endes?$", word, re.IGNORECASE
    )


def clean_name(code, name):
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
    changed = True
    while changed:
        changed = False
        for t in TYPE_WORDS:
            if n.endswith(" " + t) or n == t:
                rest = n[: -len(t)].rstrip()
                # "Experimentelles Praktikum": an adjective before the type word makes it the name
                # (-ell, -al, -iv, -är only as -es / -er: "Signale", "Modelle" are nouns)
                words = rest.split() or [""]
                if re.search(
                    r"(isch|lich|ig)(e|er|es|en)$|(ell|al|iv|är)(es|er)$", words[-1]
                ) or is_participle(words[-1], t):
                    break
                # "Freies Praktikum": nothing but -es words is no name of its own
                if t in ("Praktikum", "Seminar") and all(w.endswith("es") for w in words):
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

    rows, meta, issues = [], {}, []
    for words in pages(args.pdf):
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
        body = sorted(
            (w for w in words if y_top < w[2] < footer_y - 2),
            key=lambda w: (round(w[2]), w[1]),
        )
        current = None
        for text_, x0, y0, _ in body:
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

    by_code = OrderedDict()
    for r in rows:
        r["raw"] = " ".join(r["name"])
        r["clean"] = clean_name(r["code"], r["raw"])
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
