#!/usr/bin/env python3
"""Validate a generated JSON file against the schema of one task.

Usage:
    python3 scripts/validate.py <task> <output file> [--list <list_<faculty>.json>] [--plan <plan_<major>.json>]

<task> is one of: dates, degree, locations, timetable.

Checks, in addition to the JSON schema itself:
  * no keys that the schema does not define (at any nesting level)
  * `date` formats are real calendar dates
  * `uri` formats are absolute http(s) URLs without raw spaces/non-ASCII
  * timetable: a group index is at most its category (group 2.3 does not
    exist), and every slot ends after it starts; the app refuses the first
    and cannot show the second; no text holds an apostrophe ' right before
    , ] or } (the app refuses it: its fingerprint could not tell it apart)
  * dates: `lectureEnd` is not before `lectureStart`; the app refuses it. No
    event ends before it starts; the app takes the file but never shows it
  * degree and locations: at least one entry; the app refuses an empty file
  * locations: codes unique in any case (the app keeps only the last)
  * timetable: `degreeProgram`, if present, is one value on every entry, the
    bare name of a degree file (`B-ABC` for `B-ABC.degree`): a valid file
    name (below), no path, no extension; the app looks the degree file up by
    exactly this name
  * degree: codes unique in any case (the app compares them upper case, so
    `ABC1` and `abc1` are one code), descriptions at most 100 words per
    language, texts single-line without Markdown; with --list (the working
    file of parse_list.py): every code of the abbreviation list is present,
    spelled exactly as in the list (this check is the most important one), and
    list codes come first, in list order, before handbook-only codes. Of list
    codes that differ only in case one is enough: they are one to the app. With
    --plan (the working file of parse_studyplan.py): every `lp` value is the
    LP of a study plan module that is not an elective slot (so no LP is
    invented or taken from a slot); the number of entries with LP is printed.
  * the file name saves on Windows, macOS / iOS, Linux and Android (the app
    names a timetable after its file, without the extension, so all of this
    holds for that part): not empty, none of < > : " / \\ | ? * or control
    characters, no trailing dot or space, no reserved Windows device name
    (CON, PRN, AUX, NUL, COM1-9, LPT1-9, CONIN$, CONOUT$, also before an
    extension), at most
    245 bytes; and the extension the task uses.
The output file must contain JSON, whatever its extension (timetables use
`.timetable`, degree files `.degree`, all other tasks `.json`).
Exit code 0 = valid. Anything else = do NOT deliver the file.
"""

import json
import math
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

try:
    import jsonschema
except ImportError:
    print("jsonschema missing: run `pip install jsonschema --break-system-packages`")
    sys.exit(3)

SKILL_DIR = Path(__file__).resolve().parent.parent
VALIDATOR_CLS = jsonschema.Draft202012Validator
TASKS = ("dates", "degree", "locations", "timetable")
# The extension each task's output file ends in.
EXTENSIONS = {"timetable": ".timetable", "degree": ".degree"}
MAX_DESCRIPTION_WORDS = 100

# The app's own file name rule (`src/lib/primitives/name.ts`): Windows / FAT
# are the strictest of the systems the files land on, so theirs apply.
FORBIDDEN_NAME = re.compile(r'[<>:"/\\|?*\x00-\x1f\x7f]')
RESERVED_NAME = re.compile(
    r"^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)$", re.IGNORECASE
)


def segment_problems(name):
    """The app's file name rule for one name (a file without its extension, or a degreeProgram)."""
    problems = []
    if not name:
        problems.append("is empty")
    if FORBIDDEN_NAME.search(name):
        problems.append('contains one of < > : " / \\ | ? * or a control character; use -')
    if name.endswith((".", " ")):
        problems.append("ends with a dot or space")
    if RESERVED_NAME.match(name.split(".")[0].rstrip()):
        problems.append("reserved on Windows")
    if len(name.encode("utf-8")) > 245:
        problems.append("longer than 245 bytes")
    return problems


def name_problems(output_path, task):
    name = Path(output_path).name
    extension = EXTENSIONS.get(task, ".json")
    problems = []
    if not name.endswith(extension):
        problems.append(f"file name {name!r}: must end in {extension}")
    stem = name.removesuffix(extension)
    problems += [f"file name {name!r}, without {extension}: {p}" for p in segment_problems(stem)]
    return problems


def resolve(instance, schema):
    """For oneOf/anyOf, return the branch the instance matches (else the schema itself)."""
    for combo in ("oneOf", "anyOf"):
        if combo in schema:
            matches = [b for b in schema[combo] if VALIDATOR_CLS(b).is_valid(instance)]
            if len(matches) == 1:
                return resolve(instance, matches[0])
            return {}  # no/ambiguous match: already reported by the schema errors
    return schema


def extra_keys(instance, schema, path="$"):
    """Yield paths of keys not declared in the schema's `properties`."""
    schema = resolve(instance, schema)
    errors = []
    if isinstance(instance, dict) and "properties" in schema:
        for key, value in instance.items():
            if key not in schema["properties"]:
                errors.append(f"{path}.{key}: key not defined in schema")
            else:
                errors += extra_keys(value, schema["properties"][key], f"{path}.{key}")
    elif isinstance(instance, list) and "items" in schema:
        for i, item in enumerate(instance):
            errors += extra_keys(item, schema["items"], f"{path}[{i}]")
    return errors


def uri_problems(instance, schema, path="$"):
    schema = resolve(instance, schema)
    errors = []
    if schema.get("format") == "uri" and isinstance(instance, str):
        try:
            parsed = urlparse(instance)
            # raises on a port that is no number or out of range
            parsed.port
        except ValueError:
            parsed = None
        if (
            parsed is None
            or parsed.scheme not in ("http", "https")
            or not parsed.hostname
            # characters a browser (and the app) refuses in a host name
            or any(c in "<>^|%\\" for c in parsed.hostname)
        ):
            errors.append(f"{path}: not an absolute http(s) URL")
        if any(c.isspace() or ord(c) > 127 for c in instance):
            errors.append(
                f"{path}: URL contains spaces or non-ASCII characters (percent-encode them)"
            )
    if isinstance(instance, dict) and "properties" in schema:
        for key, value in instance.items():
            if key in schema["properties"]:
                errors += uri_problems(
                    value, schema["properties"][key], f"{path}.{key}"
                )
    elif isinstance(instance, list) and "items" in schema:
        for i, item in enumerate(instance):
            errors += uri_problems(item, schema["items"], f"{path}[{i}]")
    return errors


def is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def finite_float(text):
    value = float(text)
    if math.isinf(value):
        raise ValueError(f"number {text} is out of range")
    return value


def no_constant(name):
    raise ValueError(f"{name} is not valid JSON (write a number or null)")


def timetable_problems(data):
    """Rules of the app's timetable format that the JSON schema can't express."""
    errors = []
    if not isinstance(data, list):
        return errors

    def minutes(t):
        # a malformed time is reported by the schema; it is skipped here
        if not isinstance(t, dict) or not all(
            is_number(t.get(key)) for key in ("hour", "minute")
        ):
            return None
        return t["hour"] * 60 + t["minute"]

    programs = {
        s["degreeProgram"]
        for s in data
        if isinstance(s, dict) and isinstance(s.get("degreeProgram"), str)
    }
    if programs and any(isinstance(s, dict) and "degreeProgram" not in s for s in data):
        errors.append("degreeProgram: set on some entries only; set it on all or none")
    if len(programs) > 1:
        errors.append(
            f"degreeProgram: differs between entries ({', '.join(sorted(programs))}); "
            f"one timetable has one degree file"
        )
    for program in sorted(programs):
        if program.endswith((".degree", ".json")):
            errors.append(
                f"degreeProgram {program!r}: the bare name, without extension "
                f"({program.rsplit('.', 1)[0]!r})"
            )
        for problem in segment_problems(program):
            errors.append(f"degreeProgram {program!r}: {problem} (a name, not a path)")

    for i, s in enumerate(data):
        if not isinstance(s, dict):
            continue
        name = s.get("name")
        group = s.get("group")
        if isinstance(group, dict):
            cat, idx = group.get("category"), group.get("index")
            # 2.0 is an integer to the schema too
            if is_number(cat) and is_number(idx) and idx > cat:
                errors.append(
                    f"$[{i}].group ({name}): index {idx} exceeds category {cat}; "
                    f"category n has groups n.1 to n.n"
                )
        repeat = s.get("repeat") if isinstance(s.get("repeat"), dict) else {}
        slots = repeat.get("dates") if repeat.get("type") == "I" else [repeat]
        for j, slot in enumerate(slots if isinstance(slots, list) else []):
            if not isinstance(slot, dict):
                continue
            start, end = minutes(slot.get("startTime")), minutes(slot.get("endTime"))
            if start is not None and end is not None and end <= start:
                where = f"$[{i}].repeat" + (
                    f".dates[{j}]" if repeat.get("type") == "I" else ""
                )
                errors.append(f"{where} ({name}): endTime is not after startTime")
    return errors


def dates_problems(data):
    """Rules of the app's dates format that the JSON schema can't express."""
    if not isinstance(data, dict):
        return []
    errors = []
    start, end = data.get("lectureStart"), data.get("lectureEnd")
    # ISO dates compare as strings; malformed ones are the schema's to report.
    if isinstance(start, str) and isinstance(end, str) and end < start:
        errors.append(f"$.lectureEnd: {end} is before lectureStart {start}")
    for i, event in entries_of(data, "events"):
        start, end = event.get("startDate"), event.get("endDate")
        if isinstance(start, str) and isinstance(end, str) and end < start:
            errors.append(
                f"$.events[{i}].endDate: {end} is before startDate {start}; "
                f"the app never shows the event"
            )
    return errors


def entries_of(data, key):
    """The entries of the file's list `key` that are objects, with their index;
    anything else is left to the schema errors."""
    entries = data.get(key) if isinstance(data, dict) else None
    if not isinstance(entries, list):
        return []
    return [(i, e) for i, e in enumerate(entries) if isinstance(e, dict)]


def subjects_of(data):
    return entries_of(data, "subjects")


def code_problems(data, key):
    """The app refuses a file whose list `key` is empty (the schema lets it
    default to empty) and looks codes up in upper case: `ABC1` and `abc1` are
    one."""
    if isinstance(data, dict) and data.get(key, []) == []:
        return [f"$.{key}: empty; the app refuses the file"]
    errors, seen = [], {}
    for i, entry in entries_of(data, key):
        code = entry.get("code")
        if not isinstance(code, str):
            continue  # reported by the schema
        j = seen.setdefault(code.upper(), i)
        if j != i:
            errors.append(
                f"$.{key}[{i}].code: {code!r} already used by $.{key}[{j}]"
                + ("" if data[key][j]["code"] == code else " (codes ignore case)")
            )
    return errors


def degree_problems(data):
    """Rules of degree/instructions.md that a JSON schema can't express."""
    errors = code_problems(data, "subjects")
    for i, s in subjects_of(data):
        code = s.get("code")
        for field in ("name", "description", "test"):
            texts = s.get(field)
            if not isinstance(texts, dict):
                continue  # reported by the schema
            for lang, text in texts.items():
                if not isinstance(text, str):
                    continue
                where = f"$.subjects[{i}].{field}.{lang} ({code})"
                if text != text.strip() or "\n" in text:
                    errors.append(f"{where}: leading/trailing whitespace or line break")
                if re.search(r"(\*\*|__|^#|^\s*[-*•] )", text):
                    errors.append(
                        f"{where}: looks like Markdown or a bullet list; use plain prose"
                    )
                if field == "description":
                    words = len(text.split())
                    if words > MAX_DESCRIPTION_WORDS:
                        errors.append(
                            f"{where}: {words} words, max {MAX_DESCRIPTION_WORDS}"
                        )
    return errors


def jpath(error):
    return "$" + "".join(
        f"[{p}]" if isinstance(p, int) else f".{p}" for p in error.absolute_path
    )


def describe(error):
    """Readable messages; for oneOf, report the errors of the branch picked by `type`."""
    if error.validator == "oneOf" and isinstance(error.instance, dict):
        kind = error.instance.get("type")
        branch = [
            s
            for s in error.context
            if kind is not None
            and s.schema_path
            and s.schema_path[0] == pick_branch(error, kind)
        ]
        if branch:
            return [m for s in branch for m in describe(s)]
        return [
            f"{jpath(error)}: matches none (or several) of the allowed shapes; "
            f'`type` must be "I" (with `dates`) or a weekly value (with `day`)'
        ]
    if error.validator == "pattern" and "'(?!" in str(error.validator_value):
        # the app's fingerprint rule (`breaksHash` in src/lib/primitives/subject.ts)
        return [
            f"{jpath(error)}: {error.instance!r} has an apostrophe ' right before , ] or }}; "
            f"the app refuses it (write ’ or leave the apostrophe out)"
        ]
    return [f"{jpath(error)}: {error.message}"]


def pick_branch(error, kind):
    for i, branch in enumerate(error.validator_value):
        t = branch.get("properties", {}).get("type", {})
        if t.get("const") == kind or kind in t.get("enum", []):
            return i
    return None


def working_list(path, key):
    """The list `key` of a working file; empty where another file was given."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    found = data.get(key) if isinstance(data, dict) else None
    return found if isinstance(found, list) else []


def list_coverage(data, list_path):
    """Every code of the abbreviation list must be in the output (exact spelling),
    or another code of the list that is the same to the app."""
    entries = working_list(list_path, "entries")
    if not entries:
        return [f"--list {list_path}: no codes in it, so nothing was checked; give the file of parse_list.py"]
    # a code that is no string is reported by the schema
    subjects = [s for _, s in subjects_of(data) if isinstance(s.get("code"), str)]
    have = {s["code"] for s in subjects} & {e["code"] for e in entries}
    held = {c.upper(): c for c in have}
    absent = [e["code"] for e in entries if e["code"] not in have]
    missing = [c for c in absent if c.upper() not in held]
    print(
        f"list coverage: {len(entries) - len(missing)} of {len(entries)} list codes present"
    )
    for c in absent:
        if c.upper() in held:
            print(f"INFO list code {c!r} is covered by {held[c.upper()]!r} (codes ignore case)")
    errors = [f"list code {c!r} missing from the output" for c in missing]
    # order: list codes first, in list order; handbook-only codes after them
    rank = {e["code"]: i for i, e in enumerate(entries)}
    last, seen_other = -1, None
    for s in subjects:
        c = s["code"]
        if c in rank:
            if seen_other is not None:
                errors.append(
                    f"list code {c!r} comes after handbook-only code {seen_other!r}; list codes go first"
                )
                break
            if rank[c] < last:
                errors.append(f"list code {c!r} is out of list order")
                break
            last = rank[c]
        elif seen_other is None:
            seen_other = c
    return errors


def plan_check(data, plan_path):
    """Every lp value must be the LP of a non-slot study plan module."""
    modules = working_list(plan_path, "modules")
    if not modules:
        return [f"--plan {plan_path}: no modules in it, so nothing was checked; give the file of parse_studyplan.py"]
    allowed = {m["lp"] for m in modules if m.get("lp") is not None and not m.get("slot")}
    subjects = [s for _, s in subjects_of(data)]
    with_lp = [s for s in subjects if "lp" in s]
    print(f"lp: {len(with_lp)} of {len(subjects)} entries have LP")
    return [
        f"{s.get('code')!r}: lp {s['lp']} is not the LP of any study plan module (slots excluded)"
        for s in with_lp
        # a non-number is reported by the schema
        if isinstance(s["lp"], (int, float)) and s["lp"] not in allowed
    ]


def take_option(args, flag):
    if flag not in args:
        return None
    i = args.index(flag)
    if i + 1 >= len(args):
        print(__doc__)
        sys.exit(1)
    value = args[i + 1]
    del args[i : i + 2]
    return value


def main():
    # codes and names hold more than the console encoding of Windows does
    sys.stdout.reconfigure(encoding="utf-8")
    args = sys.argv[1:]
    list_path = take_option(args, "--list")
    plan_path = take_option(args, "--plan")
    if len(args) != 2 or args[0] not in TASKS:
        print(__doc__)
        sys.exit(1)
    task, output_path = args[0], args[1]
    schema_path = SKILL_DIR / task / "schema.json"

    try:
        schema = json.loads(schema_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"SCHEMA ERROR: {schema_path} cannot be loaded ({exc}).")
        print("The schema itself is broken. Do not edit it; report this to the user.")
        sys.exit(4)

    try:
        # Python reads NaN, Infinity and 1e400; JSON.parse in the app does not
        data = json.loads(
            Path(output_path).read_text(encoding="utf-8"),
            parse_constant=no_constant,
            parse_float=finite_float,
        )
    except (OSError, ValueError) as exc:
        print(f"OUTPUT ERROR: {output_path} is not valid JSON ({exc}).")
        sys.exit(1)

    global VALIDATOR_CLS
    VALIDATOR_CLS = jsonschema.validators.validator_for(schema)
    validator = VALIDATOR_CLS(schema, format_checker=VALIDATOR_CLS.FORMAT_CHECKER)
    errors = []
    for e in validator.iter_errors(data):
        errors += describe(e)
    errors += extra_keys(data, schema)
    errors += uri_problems(data, schema)
    errors += name_problems(output_path, task)
    if task == "timetable":
        errors += timetable_problems(data)
    if task == "dates":
        errors += dates_problems(data)
    if task == "locations":
        errors += code_problems(data, "locations")
    if task == "degree":
        errors += degree_problems(data)
        if list_path:
            errors += list_coverage(data, list_path)
        if plan_path:
            errors += plan_check(data, plan_path)

    if errors:
        print(f"INVALID ({len(errors)} problem(s)):")
        for err in errors:
            print("  -", err)
        sys.exit(1)
    print("VALID")


if __name__ == "__main__":
    main()
