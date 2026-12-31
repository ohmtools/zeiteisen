# Known issues

Rare, harmless cases that are left on purpose: mending them would cost more code
than they are worth. Do not report or mend them again, unless one turns out to
be more frequent or worse than it says here. The commit tells the reasons and
how it was mended before. An entry goes when its case is gone; open tasks do not
belong here.

What comes from the shared components stands in the
[design's list](https://github.com/ohmtools/design/blob/main/KNOWN_ISSUES.md).

## Grid and groups

- A class shorter than 15 minutes that ends at 19:00 reaches a few pixels below
  the last line of the grid. (`09408e4`)
- In English, on a small phone with text at 170 % and more, the names of the
  days touch each other. (`bdbbeb4`)
- Two classes of one group and subject with the same start and room read the
  same in the groups, though their end or later dates differ. (`dcaa12e`)
- The classes of a group stand out a moment longer if the keyboard closes its
  category while the mouse rests on it. (`e5fc0d1`)
- A room of more than about ten characters, such as "KA.101/102/103", runs into
  the class beside it where two share a day's width. The details name it whole.
  (`547857e`)
- Where a class has unclear dates and its block one line left, the warning takes
  the place of the room. (`800e181`)

## Class form

- A phone turned with the form open does not scroll back to the place that was
  in sight. (`2efde9b`)
- Where the calendar does not load, its empty place stays open; that a part is
  missing is said. (`fcffe10`)

## Notes

- "n" pressed in the first moments of a start is lost. (`1bb5726`)
- Notes of a thousand lines take some tenths of a second more to open.
  (`c1240c7`)
- In a line over several rows with long links before the caret, the word just
  written can move up as the notes are read again. (`c1240c7`)
- An answer to the question of a link changes nothing if another tab has written
  above that line meanwhile. (`9a5188c`)

## Undo

- Two neighbours deleted, the lower one first, and brought back in that same
  order are swapped; so are those whose neighbours were renamed in between.
  (`3e3077e`)

## Several tabs, full storage

- That the browser refuses to store is said once, in red, with the first change
  it refuses. An import or a deletion is told as done all the same, and so are
  the changes after it. (`c018811`)
- Two tabs that add the same timetable at once give the profile two of it.
  (`1dd66a3`)
- A change that the full storage refused stays in its tab, and is stored once
  there is room, though a second tab has loaded a backup with the same text
  under that key. (`85f8c46`)
- Dates of the catalog that the full storage refused stay in their tab, though
  another tab ignores the catalog by now. (`05d5342`)
- A tab in the background may say once that dates or places are new as another
  tab changes the catalog's address. (`7db04e1`)
- A form of a class closes, and what was typed is gone, if another tab deletes a
  class before it in the same timetable. (`6483bc0`)
