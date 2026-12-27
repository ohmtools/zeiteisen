# Design decisions: read this before editing the skill

This file is for whoever changes the skill (a person or Claude), not for
running a task. It records why the skill is built the way it is, so that
edits keep it consistent. When a new decision is made, add it here.

## 1. Purpose and consequences

The output is consumed **automatically** by a timetable app. Nobody reviews a
file before the app uses it. Everything else follows from that:

- **A wrong value is worse than a missing one.** The skill never guesses. If
  a value is uncertain or doesn't fit the schema, it asks the user
  (SKILL.md, "ask instead of guessing").
- **Questions are collected.** All open points of a run go into one message,
  after all tasks have been drafted as far as possible, so the files are
  ready as soon as the user answers. Drafts stay out of the outputs folder
  until nothing is open.
- **No invented content.** SWS, LP, exam forms and descriptions come only
  from the source documents. A list code without a handbook module gets its code
  and name, and "Keine Angabe" / "Not specified" where the schema demands a
  value. General knowledge never fills a field.

## 2. Priorities

When two goals conflict, the higher one wins:

1. **Completeness of codes.** Every code of the abbreviation list (and every
   subject of a timetable) is in the output, spelled exactly as printed.
   Timetables look subjects up by code; a missing code breaks the app.
2. **Correctness.** No value that isn't backed by the source.
3. **Richness.** Descriptions, translations, SWS splits. Nice to have.

Checks for priority 1 are enforced by scripts (`parse_list.py` recounts the
codes from the plain PDF text; `validate.py --list` fails on a missing list
code or a list code out of order), not just described in prose. The recount
must not depend on knowing the course types: it accepts any short type token,
so a faculty using a type this skill has never seen still gets counted.
Likewise, `parse_studyplan.py` checks its rows against the plan's own
`Summe` lines, and `validate.py --plan` rejects an `lp` that is not the LP of
a non-slot plan module.

## 3. The schemas are fixed

- `<task>/schema.json` is the contract with the app. **Never change a schema
  to make output fit.** If the schema must change, that is an app change and
  the user decides it.
- `scripts/validate.py` checks what a JSON schema can't (unknown keys, real
  dates, URL format, unique codes, 100-word descriptions, plain text). A
  rule that can be checked mechanically belongs in the validator.
- Codes are unique in a degree file. Never offer "two entries
  with the same code" as an option. The app ignores their case, so list codes
  that differ only in case share one entry, spelled like the first; which
  name it gets is a question only if their names differ. Building codes are
  unique in the same way.

## 4. Generic, not programme-specific

The skill must work for every programme and faculty of the university, and
input layouts change between semesters.

- **Examples use placeholders only**: codes like `ABC3`, `MOD1`, `mMOD3/1`,
  `MOD/A`, `MOD2-NZ`, `101XYZ`; names like "Beispielfach", "Technik",
  "Muster Max"; rooms like `XY.123`; `<Kohorte>`, `<anderer Studiengang>`.
  Never real subject names, subject codes or programme codes, not even in
  code comments. When a real case motivates a rule, describe its pattern
  with a placeholder.
- Exception: things that are the fixed target of a task, such as the
  university's own web pages and the building codes on its locations page.
- Instructions describe a **reference layout** and tell the model to work
  out a different layout from the document itself, map what is unambiguous
  and ask about the rest. Don't hard-code one faculty's format as the only
  one.

## 5. Decided rules vs. questions

- A recurring question the user has answered once becomes a **decided rule**:
  write it into the task's `instructions.md` (with a generic example) and,
  if it is mechanical, into the script. Mark it as decided so it is not
  asked again.
- Keep "Ask the user" sections short and limited to real conflicts
  (ambiguous names without a tie-breaker, two candidate modules, missing
  required data, broken layouts).
- Current decided rules for degree files (details in its
  `instructions.md`):
  - A code takes precedence. A list code without its own handbook module
    takes a module with an **equal** name, even if that module has another
    code. Merely similar names (extra number, group letter, cohort,
    course-form word) don't match.
  - A handbook statement of equivalence ("inhaltsgleich zu … <code>") is a
    match.
  - A name starting with a different code: drop that code. A name empty
    after cleaning: keep it as printed.
  - List-only codes: code and name only, no generated description.
  - Rows of one code naming different subjects, with no single `SU` row to
    prefer (e.g. `SU` and `SU/Pr` rows with different names), stay a question
    for the user. Don't add further tie-breakers (like "prefer the row whose
    Typ is exactly `SU`"): which name is right can't be told from the list.
  - LP come only from the study plan (Studienplan), the binding document; a
    different handbook value is reported, not used. In the semester plan one
    identifier over several semesters is summed, never over several plans; in
    catalogues a repeated identifier is the same module. Parts keep their own
    LP; a whole module listed only as parts gets their sum. Elective-slot rows
    never pass their LP to catalogue modules or numbered electives. Course- type
    / group variants of one module (`MOD/A`, lab-only `MOD`, `MOD2-NZ`) all get
    the module's LP (no split by `Typ`, unlike SWS). A part code whose plan
    module is listed only as a whole, and any code without a plan module, gets
    no `lp` key (never `0`). The study plan adds no entries.
  - SWS without a stated category go to `lecture`. A code's SWS are limited
    to the course types of its list rows (`MOD/A` `SU`, `MOD` `Pr` → lecture
    for one, laboratory for the other), so one module's hours are not
    counted once per code; a type the mapping doesn't know restricts nothing.

## 6. Where things live

| File | Role |
|---|---|
| `SKILL.md` | Trigger description, the workflow for all tasks, output format and file names. Kept short; details go into task folders. |
| `<task>/instructions.md` | Everything task-specific: inputs, steps, field rules, what to ask. |
| `<task>/schema.json` | Fixed output contract (see 3). |
| `<task>/*.py`, `scripts/validate.py` | Deterministic work: parsing, counting, cleaning, checking. |
| `no-shell.md` | The same workflow without Python. |
| `DESIGN.md` | This file. |

Division of labour: **scripts do what is mechanical and repeatable**
(rebuilding table rows, cleaning names, recounting codes, validating);
**instructions cover judgement** (matching modules, writing descriptions,
deciding when to ask).

## 7. Script conventions

- Standard library plus poppler-utils (`pdftotext`, `pdftoppm`); in addition
  `timetable/parse.py` needs `numpy`, `pillow` and `scipy`, `validate.py`
  `jsonschema`. Don't add heavier dependencies.
- Exit codes: `0` = fine; `2` = issues need a decision; `1` = input not
  recognised / invalid output; `3` = missing dependency; `4` = broken schema.
- Issues are printed as a list. Lines starting with `INFO` are already
  decided and informational; all others require a decision. `COMPLETENESS`
  issues must always be resolved before delivery.
- Working files (`list_<faculty>.json`, `plan_<major>.json`, digests,
  `.entries.jsonl`) go to a drafts folder, never to the outputs folder.
- UTF-8 is named everywhere (`pdftotext -enc UTF-8`, `encoding="utf-8"` for
  its output and every file, `sys.stdout.reconfigure`), and no command
  redirects a script's output into a deliverable: on Windows Python's default
  is another encoding, and the skill also runs on users' own computers.

## 8. Language and style

- Skill files are written in **English**. Source documents and quoted field
  labels stay in their original language (`Prüfung`, `Lernziele`, `SU`).
- Output data is bilingual (`de` / `en`). German text follows the source;
  English uses the established terms of the field, not word-by-word
  translation.
- Descriptions: one plain paragraph, at most 100 words per language, neutral
  voice, no Markdown.

## 9. Checklist for an edit

1. Change the rule in every place that states it: `SKILL.md` (if it
   affects the workflow), the task's `instructions.md`, `no-shell.md`
   (manual equivalent of any new automated check), and the scripts.
2. Keep all examples generic (see 4), including code comments.
3. Don't touch the schemas (see 3).
4. Test changed scripts on real input documents and run
   `validate.py` (with `--list` and `--plan` for degree) on a
   real output.
5. Add a new design decision to section 5 or the relevant section here.
6. Package the skill under its unchanged name (`zeiteisen-generator`) so the
   installed version is replaced, not duplicated.

## 10. Change log

- `parse_studyplan.py`, `parse_list.py`, `parse.py`: a sign without a meaning in
  the text layer stopped them. Alone, as a bullet, it is skipped; in a word it
  is `U+FFFD` and an issue, since a letter can be missing.

- `parse_studyplan.py`: a first column headed `FS`, `Fachsemester` or the like
  makes a semester plan, too. A module twice in another table with a `Summe`
  line is an issue. A `Summe` line right below another one counts several
  semesters; one that only repeats the last semester's sum stays an issue, as
  the rows between can be missing.

- `parse_list.py`: a word with a number (`Muster4.0`) is no other code at the
  start of a name, and a code followed by a digit (`MOD10/2` for `MOD1`) no
  repetition of the code.

- `parse.py`: something behind a title's group is an issue, as is an instructor
  of a single word beside another one: a name can go on in the next line. The
  longest line of a turned box tells which way it is read.

- `parse_studyplan.py`: a line in the name column above the first row of a page
  that a table runs on to is an issue. The rest of the last name on the page
  before (`Technik der` / `festen Stoffe`) was left out without a word.

- `parse_studyplan.py`: a table outside those that were read is an issue however
  its credits are headed: `LP*`, `Credits`, `CP`, `ECTS/LP`, or, by its rows,
  with any other word or one printed upright. It was asked about only where its
  columns stood below those of the table before.

- `parse.py`: a box with a title (`MOD1:SU`) is no column label, whatever else
  it names. An instructor `Blocksberg`, `[auch Samstag]` or `n.V.` made a second
  column of the class, and the whole timetable was not recognised.

- `parse_list.py`: columns right of the names are a `COMPLETENESS` issue and no
  part of the names. Of two tables side by side the right one was lost without a
  word, as the recount takes one code a line, too.

- `parse_list.py`: a line with a type and a name but no code is a further row of
  the code above, which is printed once for several rows. Its type and name
  stood in the name of the row above (`Technik Pr Technik`). An issue where the
  names differ: a code centred in its cell stands below its first row.

- All four PDF scripts read a ligature (`ﬁ`), an umlaut written in two parts and
  a typographic or soft hyphen as what they mean (`plain`), before any rule
  looks at the text. A subject's name kept `Muster­ technik` and its type word
  `Übung`, and no search found `Graﬁk`. Codes too, so that list and timetable
  agree. Not by NFKC, which changes `²` and `½`.

- All four PDF scripts name a page without text (a scan). Its codes, modules or
  classes were missing without a word, and the recount of `parse_list.py` reads
  the same text layer, so it agreed.

- `parse_studyplan.py` keeps a whole module whose part stood in another group
  before (`MOD2/1` under `MOD1`, then again in the table of `MOD2`). It was
  missing in the working file without a word.

- `validate.py` refuses a `--list` or `--plan` file without codes or modules.
  With the two swapped it checked nothing and said `VALID`.

- `handbook_digest.py` keeps the columns beside a dropped field. A module table
  with the lecturers at its left and the hours at its right lost the hours of
  the exercises. Beside literature, whose text holds wide gaps, only hours stay.

- `parse_studyplan.py` divides header and rows into cells at their gaps, in one
  place. A name is whole below `Modul / Teilmodul`, the numbers' `Modul` or
  `Modul Nr.` heads no names, and hours wider than their header are no part of
  the name. It reads `SW` / `S`, and a name whose lines each have their hours. A
  table it can't read is an issue of its page, whatever else the file holds, as
  is a module without a name. `WPM` and `WPF` mark a slot, and `Gesamtes
  Studium` is a total.

- `validate.py` checks a file's name without its extension, as the app does:
  `B-ABC..degree` and `.degree` passed, and so did up to 255 bytes instead of
  245.

- `parse.py` finds `bei Bedarf` in any case and with a space after its `#`. `Bei
  Bedarf` made a regular class with an instructor of that name.

- `parse.py`: a comma or semicolon at the end of an instructor's line is not
  doubled by the one that joins the lines.

- `parse_studyplan.py`: different names under one identifier are an issue, in
  any two tables. Catalogues that each number from 1 lost a module: two
  catalogues with an `INFO` only, a catalogue and the semester plan without a
  word. Capitals, spaces and hyphens make no other name.

- `parse_list.py`: a word divided at the end of a line loses its hyphen
  (`Muster-` / `technik`), by the same function as in `parse_studyplan.py`. The
  hyphen stood in the app's subject name. In both it stays after a capital or a
  digit (`ABC-` / `gestützt`), and a dash with a space before it stays a dash.

- `handbook_digest.py` keeps a line that starts with `Voraussetzung für`: in a
  narrow label column `Voraussetzung für die Vergabe von Leistungspunkten`
  wraps, and the line dropped with its value was often the exam form.

- `parse.py`: an instructor's name broken at its hyphen is one name, not two. As
  `Lastname Firstname` it leaves a single word on one side of the break only;
  where it doesn't (`Muster Max-` / `Beispiel Eva`), or the next line starts
  small, it is joined and an issue. A text layer can hold that hyphen as U+2010,
  U+2011 or a soft hyphen; the joined name gets a plain `-`.

- `parse.py`: a second title in a box is no instructor. Boxes that share an edge
  are one outline to it and were read as one class; it now tells them apart by
  the cells the lines enclose, if each has a title. Without a line between them
  (one box, touching filled ones) which times and room belong to which is open:
  one entry per title and an issue. A shared edge in a break isn't read as the
  nearer row boundary, which is wrong for one of the two classes: the upper one
  ends with its row, the lower one starts with its own (`INFO`; an issue in a
  break longer than 15 minutes, where the edge can be a time). A cell without
  any text beside classes told apart like that is an issue where something dark
  is printed (its text can be a picture), else `INFO`: classes enclose blank
  space too.

- `parse_studyplan.py`: a header with several `LP` columns is an issue. Only the
  first was read, so modules of later semesters had too few LP or none. Whether
  the columns add up (semesters) or not (variants) stays open: no LP then.

- `handbook_digest.py` keeps what is not surely literature, staff or contact: a
  field name inside another field's value (`Literaturrecherche`), a line that
  stands apart and starts in another column (a centred module title), and the
  last such block when the next field starts a new module (its label comes
  again). A line too many costs a few tokens, a lost title the module.

- `parse_list.py`: with a type word or the code goes the separator beside it
  (`Beispielfach - Praktikum`), and the type word stays where the name would end
  in the middle (`inkl. Praktikum`, `1. Praktikum`). A hyphen on its word
  (`Beispiel- Praktikum`) is part of a compound: as printed. So is a name that
  lists several codes (`ABC / DEF Technik`).

- `parse_studyplan.py`: a cell under `LP` that is no plain number (`24*`,
  `12+3`) is an issue, also in a row without SWS, which was taken for a group
  heading without a word; so is a heading without any parts. No number is picked
  out of such a cell.

- `parse.py` no longer takes every text it doesn't know for an instructor
  without a word: text above the title, a title ending with `:` and digits among
  the instructors are issues. It doesn't join wrapped titles itself.

- `parse.py` assigns words, not whole `pdftotext` lines, to the boxes they start
  in: a name as wide as its box was one line with the neighbour's, which then
  had none. Pieces that can have run over the edge are an issue.

- `parse.py`: between two rows drawn closer together than its tolerance, a class
  starts with the lower row (`9:45`, not `9:30`) and ends with the upper one.
  Time labels that share a line merge into one box: an issue of its own.

- `parse_studyplan.py` adds up only rows of different semesters of one plan. A
  second plan in the PDF doubled every LP, and `validate.py --plan` could not
  see it. Where the semesters don't tell, the module gets no LP and is an issue.

- `parse_list.py` reads all text of one line in the code column as one code
  (`MOD 2`), in the recount too; where it can be two it asks. A code without
  any name beside it is an issue, no `INFO`.

- `parse_list.py` reads names in vertically centred cells (with
  `lines_above` of `parse_studyplan.py`). A name line that is nearer to the
  code below it, but not surely that code's, is an issue; before, the row
  above got it without a word.

- The degree parsers' open cases. Only what is certain is taken out of a table
  or a name (`INFO`); what the PDF leaves open stays as it was read before and
  is an issue, never a silent guess. `parse_list.py`: whether the word before a
  type word is an adjective is told by its ending, which must fit the type word
  and the word before (`Propeller Übung` loses it, `mit begleitender Übung`
  keeps it); where a noun's ending fits too (`Begleitende Übung`, `Legende
  Übung`) the name stays whole and is an issue, unless another row has the noun
  alone. A single word with a bare -e or -er is a noun (`Werkstoffe Übung`,
  `Strömungslehre Übung`: asking there was a false alarm for one name in four),
  apart from the few adjectives formed that way (`Freie Übung`, `Geführte
  Übung`). A page footer without `Seite` is a line
  below the last row that stands at one height on several pages, far from the
  table on one of them, or, on one page, far from the table without a code.
  `parse_studyplan.py`: a caption that starts with a number or an identifier
  (`2 Module sind zu wählen`) is no module where it stands outside the name
  column; a group heading in the name column (`MOD2 Beispielgruppe` below row
  `1`) is no part of the name above where its own parts follow and it stands as
  far away as a row. A row below the line that ended a table is an issue.

- Follow-up to the abbreviation list fixes below. A `Seite N` line is the
  footer when no row stands beside or below it, whatever is at its left
  margin. Adjectives in -end, -iert, -andt keep the type word only where their
  ending fits it or they are written small, so that a noun
  (`Beispielkalender Seminar`) loses it.

- Follow-up to the study plan fixes below. A sentence with the words SWS and LP
  is skipped with its next lines, but ends no table: it can be a caption
  between two rows, and the rows below it were lost without a word. Parts
  listed in a module's name cell (`15a Teil Theorie`) are modules without LP,
  not part of its name. A `Summe` line may count from the last `Summe` line or
  from any header since: below rows without a `Summe`, a header repeats within
  the semester or starts a new plan, and only the sums tell which.

- `validate.py` refuses what the app would drop or refuse: an event that ends
  before it starts, an empty degree or locations file, a building code used
  twice (in any case; two addresses for one code are a question). Of list
  codes that differ only in case it takes one: they are one code to the app,
  and before no file could pass for such a list. With `--list` a code that is
  no string is reported instead of crashing it.

- `parse.py` drops no class without a word: classes filled with a strong
  colour are found, and text inside the grid that lies in no detected box is
  an issue, as are classes on a later page and a cell that prints dates (type
  `I` stays manual, timetable rule 9). A solid shape counts only inside the
  grid and outside outlined classes: a logo above the grid must not become the
  topmost box, nor a marker in a class a second one. `INFO` in a cell's text
  no longer hides that cell's issue. It reads `Wintersemester 2026/27` and a
  code like `ABC3/4` (`ABC3-4` in the file names), takes `--semester`, exits
  with `3` when a package or poppler-utils is missing and reads `pdftotext` as
  UTF-8 on every system.

- Schema change (user decision, from the app): no subject text (`name`,
  `note`, `degreeProgram`, `professor`, `location`) holds an apostrophe `'`
  right before `,`, `]` or `}` (a `pattern` in the timetable schema;
  `validate.py` words it): the app's fingerprint of a timetable could not
  tell such a text apart from other fields.

- Schema change (user decision, from the app): a group's `category` is at
  most 99 (`maximum` in the timetable schema): an absurd one from a typo
  hung the app's group tree. `CONIN$` and `CONOUT$` are reserved names like
  `CON` (`validate.py`, SKILL.md, no-shell.md).

- Fixes to the degree parsers. `handbook_digest.py`: a literature list, staff
  or contact field set in only a little no longer swallows the rest of the
  handbook (the next line at its label's column ends it), and a number alone
  on its line is a page number only at the page's edge, elsewhere a value.
  `parse_studyplan.py`: a line that starts where the names do is a wrapped
  name, also with a number in front (`Beispiel` / `4.0 Muster`) or beside a
  second line in another column; names in vertically centred cells go to
  their own row; `Summer …` is no `Summe` line; a group heading ends with its
  table or semester, and parts below a header repeated on a new page are an
  issue unless they carry the heading's own code; a semester that runs over
  such a page still adds up; the semester's number is no identifier, `WPM 1`
  is not module `1`, and a row with LP but without a digit in its identifier
  is an issue (never guessed: a label column would merge rows without a
  word). `parse_list.py`: the columns come from the one header line and
  `Seite` in a name is no footer; more adjectives keep their type word
  (`Begleitendes Seminar`, `Freies Praktikum`; an English plural is then kept
  as printed too); `mMOD1` loses the code `MOD1` in its name, `3D` keeps
  `3D-Muster`. Both join `Beispiel-` / `und Musterkunde` with a space. All
  read and print UTF-8 on every system, and step 5 writes the `.degree` file
  itself. The list type `Tu` counts as `exercise`.

- Fixes from a code review: `validate.py` refuses `NaN`, `Infinity` and
  numbers out of range (the app's `JSON.parse` / zod refuse them), applies
  the group rule to `2.0`-style numbers too, reports a malformed time or URL
  (bad port, characters a browser refuses in a host) instead of crashing or
  passing it. `handbook_digest.py` takes only a page's first and last line
  as running header / footer, so field lines repeated on every page stay.
  `parse_list.py` keeps a type word after adjectives in -ell, -al, -iv, -är
  (`Experimentelles Praktikum`). `parse.py` joins a bracket or `bei Bedarf`
  wrapped onto the next line, reads a four-digit year in the header and
  reports an end not after the start and a group index above its category
  as issues. `parse_studyplan.py` no longer reads a row with an ID like
  `2.1` as a section heading. `no-shell.md` lists the group rule and the
  dates' `lectureEnd` rule.

- Checks: `validate.py` compares degree codes in any case, as the app does
  (it looks them up upper case), and reports a malformed field instead of
  crashing on it. `parse_studyplan.py` reads a table that runs on to the
  next page without its header with that table's columns (`INFO`), and no
  longer crashes on a module without readable LP.

- Schema change (user decision): the folder and task are renamed to
  `degree`, its output is `<major>.degree` (plain JSON, like `.timetable`).
  A timetable's `degreeProgram` is now the bare name of that file, without
  `.degree` and never a path (`B-ABC` for `B-ABC.degree`): the app's
  catalog keeps degree files flat in `degrees/`. `validate.py` checks it is
  one value, a valid file name without extension.

- Schema change (user decision): the folder and task are renamed to
  `degreeinfo`. Timetable entries have an optional
  `degreeProgram`: always the full path of their degreeinfo file relative
  to `degreeinfo/` (user decision: never only the file name); the app reads
  a subject's name and details only from that file. It is taken from the
  user's request or asked from the user, never guessed (timetable rule 10);
  `validate.py` checks it is one value, a `.json` path of valid file names.

- Schema change (user decision): `degreeinfo` entries have an
  optional `lp` (credit points). Source: a third input, the programme's
  study plan (Studienplan), read by `degreeinfo/parse_studyplan.py`
  (now `degree/`).
