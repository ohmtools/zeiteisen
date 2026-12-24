import { Suspense, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { addWeeks, parseISO, startOfISOWeek } from "date-fns";
import { CalendarDays, Plus } from "lucide-react";
import { cn } from "cn";
import { getLocale, m } from "@/i18n";
import { HeaderActions, HeaderBrand, LockButton, type Panel } from "@/components/AppHeader";
import { lazyDeferred } from "@/components/lazyDeferred";
import { DayToggle } from "@/components/DayToggle";
import { ProfileTriggerFallback } from "@/components/ProfileTrigger";
import { TimetableGrid, type WeekView } from "@/components/TimetableGrid";
import { WeekFilterSwitch, type View } from "@/components/ViewSwitch";
import { WeekNav } from "@/components/WeekNav";
import { AppShell } from "@/components/ohmtools/app-shell";
import { Panel as PanelGroup } from "@/components/ohmtools/panel";
import { ViewControls, Views } from "@/components/ohmtools/views";
import { OverridesContext } from "@/components/OverridesContext";
import type { DataProps } from "@/components/DataControls";
import type { NotesHandle } from "@/components/NotesSection";
import type { EditRequest } from "@/components/SubjectEditor";
import type { CategoryRef } from "@/components/GroupTree";
import { Button } from "@/components/ui/button";
import type { DetailActions } from "@/components/SubjectBlock";
import { useBlockFocus } from "@/hooks/useBlockFocus";
import { useCatalog } from "@/hooks/useCatalog";
import { useCatalogSources } from "@/hooks/useCatalogSources";
import { useInstallHint } from "@/hooks/useInstallHint";
import { useNotes } from "@/hooks/useNotes";
import { useNow } from "@/hooks/useNow";
import { useOnline } from "@/hooks/useOnline";
import { useOwnData } from "@/hooks/useOwnData";
import { useSemesterDates } from "@/hooks/useSemesterDates";
import { useProfiles, type DeletionToast } from "@/hooks/useProfiles";
import { useOpenedLink, useReloadOnNewLink, useStripSharedUrl } from "@/hooks/useShareLink";
import { Catalog } from "@/lib/primitives/catalog";
import type { SubjectInformation } from "@/lib/primitives/meta";
import { uniqueName } from "@/lib/primitives/name";
import type { Profile, ProfileName } from "@/lib/primitives/profile";
import { MAX_NOTES_LENGTH } from "@/lib/primitives/storage";
import { Subjects, type Day, type Subject } from "@/lib/primitives/subject";
import type { TimetableName } from "@/lib/primitives/timetable";
import { categoriesOf } from "@/lib/primitives/tree";
import { dayOf, eventsForWeek } from "@/lib/primitives/week";
import {
  columnOf,
  type Entry,
  generalEntries,
  nextWeekWithEntries,
  shortestMinutes,
  weekEntries,
  weekFilterMatches,
  type WeekFilter,
} from "@/lib/layout";
import { DEFAULT_CATALOG_URL, degreePrograms, isOwnCatalog } from "@/lib/catalog";
import {
  dayOfDate,
  followMentions,
  isEvery,
  type Mention,
  mentionMatches,
  mentionResolver,
  mentionsOfText,
  mentionToken,
  type MentionTarget,
  onePerLine,
} from "@/lib/mentions";
import { insertInline, insertLine } from "@/lib/notes";
import { payloadFromLocation } from "@/lib/share";
import { type Kept, keptFollowed } from "@/lib/groupToggle";
import { sameHighlight, type Highlight, type SubjectRef } from "@/lib/link";
import { useArea, usePanels } from "@/lib/ohmtools/open-state";
import { toast } from "@/lib/ohmtools/toast";
import { currentStep, SHORT_QUERY, useMedia, useStep } from "@/lib/ohmtools/steps";
import { dateLabel, shortDate } from "@/lib/subjects";
import {
  calendarWeek,
  current,
  dayPick,
  defaultView,
  phoneDay,
  shownDay,
  shownWeek,
  weekPick,
  type Picked,
  type WeekPick,
} from "@/lib/view";

type PendingCaret = "end" | number | null;

// The sidebar's width is the user's (user decision, 2026-12-17), kept per panel on
// this device, not in the backup. The notes' insert bar needs 300.
const PANEL_WIDTHS = {
  groups: { min: 300, max: 560, initial: 340 },
  notes: { min: 300, max: 640, initial: 340 },
} as const;

const ProfileMenu = lazyDeferred((d) => d.ProfileMenu);
const GroupTree = lazyDeferred((d) => d.GroupTree);
const AppDialogs = lazyDeferred((d) => d.AppDialogs);
const SubjectInfoDialog = lazyDeferred((d) => d.SubjectInfoDialog);
const Settings = lazyDeferred((d) => d.Settings);
const NotesSection = lazyDeferred((d) => d.NotesSection);
const NotesActions = lazyDeferred((d) => d.NotesActions);
const UpdatePrompt = lazyDeferred((d) => d.UpdatePrompt);

export default function App() {
  const now = useNow();
  const step = useStep();
  const short = useMedia(SHORT_QUERY);
  const [pickedWeek, setPickedWeek] = useState<WeekPick | null>(null);
  const weekTime = shownWeek(pickedWeek, now);
  // One Date per shown week: a new one on every tick of `now` would build the
  // week's blocks again.
  const weekStart = useMemo(() => new Date(weekTime), [weekTime]);
  const [pickedDay, setPickedDay] = useState<Picked<Day> | null>(null);
  const day = phoneDay(pickedDay, pickedWeek, now);
  // The clock is read on the click, so the handlers do not change, and
  // re-render the grid, on every tick.
  const pickWeek = (next: Date, nextDay?: Day) => {
    const at = new Date();
    const week = weekPick(next.getTime(), at, pickedWeek);
    setPickedWeek(week);
    const value = nextDay ?? current(pickedDay, at);
    if (value !== null) setPickedDay(dayPick(value, week, at));
  };
  const pickDay = (next: Day) => setPickedDay(dayPick(next, pickedWeek, new Date()));
  const pickToday = () => {
    setPickedWeek(null);
    setPickedDay(null);
  };
  const atToday =
    weekTime === shownWeek(null, now) &&
    (step !== "narrow" || day === shownDay(null, now, weekTime));
  const sources = useCatalogSources();
  const dates = useSemesterDates(sources);
  const own = useOwnData();
  const [opened] = useState(() => new Date());
  // They decide the view until the user picks a tab: on a first visit the catalog
  // brings them after the first render. Later ones never switch it, the user may be
  // leafing through the weeks.
  const [firstDates, setFirstDates] = useState(dates.dates);
  if (firstDates === null && dates.dates !== null) setFirstDates(dates.dates);
  const [pickedView, setView] = useState<View | null>(null);
  const view = pickedView ?? defaultView(firstDates, opened);
  const [filter, setFilter] = useState<WeekFilter>("all");
  const online = useOnline();
  const {
    catalog,
    searching: catalogSearching,
    answer: catalogAnswer,
    unreachable: catalogUnreachable,
    refresh: refreshCatalog,
    fetchJson: fetchCatalogJson,
    dropFor: dropCatalogFor,
    overrides,
  } = useCatalog({
    mode: sources.mode,
    url: sources.url,
    sources: dates.sources,
    onDates: dates.install,
    // Another catalog is about to install its own dates: no toast about the old
    // ones.
    onDropDates: (next) => dates.removeCatalogDates({ quiet: next.mode !== "ignore" }),
    own: { locations: own.locations, degrees: own.degrees },
  });
  const profiles = useProfiles();
  useInstallHint();
  const { notes, setNotes } = useNotes();
  const openedLink = useOpenedLink(profiles);
  const [linkPayload, setLinkPayload] = useState(openedLink);
  const [importing, setImportingState] = useState(openedLink !== null);
  const [badLink] = useState(
    () => window.location.hash.length > 1 && payloadFromLocation() === null,
  );
  useEffect(() => {
    if (badLink) toast.error(m.import_error(), { id: "bad-link" });
  }, [badLink]);
  const [picking, setPickingState] = useState<"new-profile" | "add" | null>(null);
  const setImporting = (open: boolean) => {
    if (open && !importing) refreshCatalog();
    setImportingState(open);
  };
  const setPicking = (mode: "new-profile" | "add" | null) => {
    if (mode && !picking) refreshCatalog();
    setPickingState(mode);
  };
  const [subjectInfo, setSubjectInfo] = useState<SubjectInformation | null>(null);
  const [updating, setUpdating] = useState<TimetableName | null>(null);
  const [editing, setEditing] = useState<EditRequest | null>(null);
  const [copying, setCopying] = useState<Subject | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const blockFocus = useBlockFocus(
    gridRef,
    editing !== null || copying !== null || subjectInfo !== null,
  );
  useStripSharedUrl(importing);
  useReloadOnNewLink();
  const timetables = profiles.timetables;
  const hasTimetables = timetables.length > 0;
  // A first visit: one empty profile, not locked (its lock is the way on), and no
  // notes, which the welcome's header would put out of reach. Notes typed on the
  // welcome, after N, end it only once their panel closes.
  const unused = !hasTimetables && !profiles.locked && profiles.profiles.length <= 1;
  const [hadNotes, setHadNotes] = useState(notes !== "");
  const welcome = unused && !hadNotes;

  // The wide sidebar can be closed (user decision) and opens on the notes (user
  // decision, 2026-12-13), the other steps start without a panel. Not persisted.
  const panels = usePanels<Panel>({
    initial: currentStep() === "wide" && !welcome ? ["notes"] : [],
  });
  const panel = panels.open[0] ?? null;
  if (!hadNotes && notes !== "" && !(unused && panel === "notes")) setHadNotes(true);
  // Both panels share one `Panel`, so switching swaps a sheet's content instead of
  // sliding one out and another in. The last one stays while the sheet slides out.
  const [shownPanel, setShownPanel] = useState<Panel>(panel ?? "notes");
  if (panel && panel !== shownPanel) setShownPanel(panel);
  // The sidebar opens once the welcome has brought a timetable in.
  const [wasWelcome, setWasWelcome] = useState(welcome);
  if (wasWelcome !== welcome) {
    setWasWelcome(welcome);
    if (!unused && panel === null && step === "wide") panels.show("notes", { motion: false });
  }
  const [category, setCategory] = useState<CategoryRef | null>(null);
  // Here, as `GroupTree` is gone whenever its panel is closed. A reload forgets it.
  const [kept, setKept] = useState<ReadonlyMap<string, Kept>>(new Map());
  const [keptFor, setKeptFor] = useState(profiles.profiles);
  if (keptFor !== profiles.profiles) {
    setKeptFor(profiles.profiles);
    setKept(keptFollowed(kept, keptFor, profiles.profiles));
  }
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const [notesByKey, setNotesByKey] = useState(false);
  const openPanel = (next: Panel | null, { motion = true } = {}) => {
    const also = () => {
      setNotesByKey(false);
      if (next !== "groups") {
        setCategory(null);
        // A tree that goes fires no blur or pointer leave.
        setHighlight(null);
      }
    };
    if (next) panels.show(next, { also, motion });
    else panels.hideAll({ also });
  };

  const settings = useArea();

  const notesRef = useRef<NotesHandle | null>(null);
  const caretPending = useRef<PendingCaret>(null);
  const notesHandle = (handle: NotesHandle | null) => {
    notesRef.current = handle;
    placeCaret(caretPending, handle);
  };
  const onNotesShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!isNotesShortcut(event) || currentStep() === "narrow") return;
    event.preventDefault();
    caretPending.current = "end";
    // At once: the text area has to be on screen to take the focus.
    flushSync(() => {
      panels.show("notes", {
        motion: false,
        also: () => {
          setNotesByKey(true);
          setHighlight(null);
        },
      });
      settings.hide({ motion: false });
    });
    placeCaret(caretPending, notesRef.current);
  });
  useEffect(() => {
    window.addEventListener("keydown", onNotesShortcut);
    return () => window.removeEventListener("keydown", onNotesShortcut);
  }, []);

  const [flash, setFlash] = useState<(SubjectRef & { nonce: number }) | null>(null);
  const highlightGroup = (next: Highlight | null) => {
    const wanted = next && currentStep() === "wide" ? next : null;
    setHighlight((previous) => (sameHighlight(previous, wanted) ? previous : wanted));
  };
  const jumpToGroup = (subject: SubjectRef) => {
    openPanel("groups");
    setCategory(null);
    setFlash({ ...subject, nonce: Date.now() });
  };
  useEffect(() => {
    if (!flash) return;
    const done = setTimeout(() => setFlash(null), 1600);
    return () => clearTimeout(done);
  }, [flash]);
  const mentions = useMemo(() => mentionsOfText(notes), [notes]);
  const [blockFlash, setBlockFlash] = useState<{ mention: MentionTarget; nonce: number } | null>(
    null,
  );
  useEffect(() => {
    if (!blockFlash) return;
    const done = setTimeout(() => setBlockFlash(null), 1600);
    return () => clearTimeout(done);
  }, [blockFlash]);
  const nonce = useRef(0);
  const [noteReveal, setNoteReveal] = useState<{ start: number } | null>(null);
  const openNote = (start: number) => {
    openPanel("notes");
    setNoteReveal({ start });
  };
  useEffect(() => {
    if (!noteReveal) return;
    const done = setTimeout(() => setNoteReveal(null), 1600);
    return () => clearTimeout(done);
  }, [noteReveal]);
  const mentionInNotes = (entry: Entry) => {
    const line = insertLine(notes, notes.length, "- [ ] ");
    const next = insertInline(line.text, line.caret, mentionToken(entry));
    const fits = next.text.length <= MAX_NOTES_LENGTH;
    if (fits) setNotes(next.text);
    else {
      toast.error(
        m.notes_full({ max: new Intl.NumberFormat(getLocale()).format(MAX_NOTES_LENGTH) }),
      );
    }
    caretPending.current = fits ? next.caret : "end";
    flushSync(() => {
      openPanel("notes", { motion: false });
      settings.hide({ motion: false });
    });
    placeCaret(caretPending, notesRef.current);
  };

  const following = useRef<{
    before: Profile[];
    relinkIn: ProfileName | null;
    deletion?: DeletionToast;
  } | null>(null);
  const notesNow = useRef(notes);
  useEffect(() => {
    notesNow.current = notes;
  }, [notes]);
  // Links in the notes follow their class (user decision): around every change that can
  // hit one `followMentions` compares the profiles. Renaming and switching off touch
  // none.
  const watched =
    <A extends unknown[], R extends DeletionToast | void>(
      change: (...args: A) => R,
      relink: boolean,
    ) =>
    (...args: A): R => {
      following.current = {
        before: profiles.profiles,
        relinkIn: relink ? profiles.activeName : null,
      };
      const deletion = change(...args);
      following.current.deletion = deletion ?? undefined;
      return deletion;
    };
  useEffect(() => {
    const pending = following.current;
    if (!pending || pending.before === profiles.profiles) return;
    following.current = null;
    const old = notesNow.current;
    const { text, moved, lost } = followMentions(
      old,
      pending.before,
      profiles.profiles,
      dates.dates,
      pending.relinkIn,
    );
    // A second toast would cover the "Undo" of the first.
    const lostText = lost > 0 ? m.toast_mentions_lost({ count: lost }) : undefined;
    if (moved > 0) {
      setNotes(text);
      toast.success(m.toast_mentions_moved({ count: moved }), {
        description: lostText,
        duration: 8000,
        action: {
          label: m.undo(),
          onClick: () => {
            if (notesNow.current === text) setNotes(old);
            else toast.error(m.toast_undo_refused());
          },
        },
      });
    } else if (lostText && pending.deletion) pending.deletion.describe(lostText);
    else if (lostText) toast.warning(lostText);
  }, [profiles.profiles, dates.dates, setNotes]);
  const watchedProfiles = {
    ...profiles,
    editSubjects: watched(profiles.editSubjects, true),
    replaceTimetable: watched(profiles.replaceTimetable, true),
    removeSubject: watched((name: TimetableName, index: number) => {
      blockFocus.classDeleted();
      return profiles.removeSubject(name, index);
    }, false),
    removeTimetable: watched(profiles.removeTimetable, false),
    remove: watched(profiles.remove, false),
  };

  const offerCatalog = online ? catalog : Catalog.empty;
  // Going online would bring nothing while the catalog is ignored.
  const catalogOffline = !online && sources.mode !== "ignore";
  const categoryHighlight = categoryLit(
    category,
    timetables,
    step === "wide" && panel === "groups",
  );

  const addEmptyTimetable = (): TimetableName | null => {
    const name = uniqueName(
      timetables.map((one) => one.name),
      m.timetable_default_name(),
    );
    const added = profiles.addTimetables([
      { name, origin: { kind: "local" }, subjects: Subjects.empty() },
    ]);
    return added ? name : null;
  };

  const dataProps: DataProps = {
    catalogMode: sources.mode,
    onCatalogMode: (mode) => {
      dropCatalogFor({ mode, url: sources.url });
      sources.setMode(mode);
    },
    catalogUrl: sources.url,
    defaultCatalogUrl: DEFAULT_CATALOG_URL,
    onCatalogUrl: (url) => {
      dropCatalogFor({ mode: sources.mode, url });
      return sources.setUrl(url);
    },
    datesManual: dates.manual,
    onUploadDates: (file) => void dates.upload(file),
    onCatalogDates: () => void dates.switchToCatalogDates(fetchCatalogJson),
    ownLocations: own.locations !== null,
    onUploadLocations: (file) => void own.uploadLocations(file),
    onCatalogLocations: own.switchToCatalogLocations,
    ownDegrees: own.degrees,
    catalogDegrees: degreePrograms(catalog),
    onReadDegrees: own.readDegrees,
    onAddDegrees: own.addDegrees,
    onRemoveDegrees: own.removeDegrees,
    profileCount: profiles.profiles.length,
    current: {
      profiles: profiles.profiles,
      active: profiles.activeName,
      dates: dates.dates,
      locations: own.locations,
      degrees: own.degrees,
      sources: dates.sources,
      catalogMode: sources.mode,
      catalogUrl: sources.url,
      notes,
    },
  };

  let week: WeekView | null = null;
  let entries = generalEntries(timetables).filter((entry) =>
    weekFilterMatches(entry.subject.repeat, filter),
  );
  if (view === "week") {
    const containsToday = calendarWeek(now) === weekTime;
    const today = dayOf(now);
    const events = eventsForWeek(dates.dates, weekStart);
    week = {
      ...events,
      today: containsToday && today !== "other" ? today : null,
      start: weekStart,
    };
    entries = weekEntries(timetables, weekStart, events);
  }

  const matches = (mention: MentionTarget, entry: Entry) =>
    (week !== null || isEvery(mention)) && mentionMatches(mention, entry);

  const actions: DetailActions = {
    locked: profiles.locked,
    onDisable: (entry) => profiles.setEnabled(entry.timetableName, [entry.index], false),
    onEdit: (entry) => {
      blockFocus.dialogOpensFromDetails();
      setEditing({ name: entry.timetableName, index: entry.index });
    },
    onCopy: (entry) => {
      blockFocus.dialogOpensFromDetails();
      setCopying(entry.subject);
    },
    onJump: (entry) => jumpToGroup({ timetableName: entry.timetableName, index: entry.index }),
    onInfo: (info) => {
      blockFocus.dialogOpensFromDetails();
      setSubjectInfo(info);
    },
    mentionsOf: (entry) => onePerLine(mentions.filter((mention) => matches(mention, entry))),
    onOpenNote: openNote,
    onMention: mentionInNotes,
  };
  const onScreen =
    step === "narrow"
      ? entries.filter((entry) => columnOf(entry.day, entry.meeting) === day)
      : entries;
  // Every block on screen that the link names pulses (user request); the week view
  // moves only when its Termin is not among them. The panel closes where it covers
  // the grid.
  const jumpToMention = (mention: MentionTarget) => {
    const status = mentionResolver(profiles.profiles, profiles.activeName, dates.dates, now).status(
      mention,
    );
    if (status.kind !== "ok") return;
    const next = status.entry;
    const shown =
      week === null
        ? onScreen.some((entry) => matches(mention, entry))
        : onScreen.some(
            (entry) => entry.key === next.key && entry.meeting.date === next.meeting.date,
          );
    if (!shown) {
      const date = next.meeting.date!;
      setView("week");
      // The day goes along: `pickDay` would bind it to the week picked so far.
      pickWeek(startOfISOWeek(parseISO(date)), columnOf(dayOfDate(date), next.meeting));
    }
    setBlockFlash({ mention, nonce: ++nonce.current });
    if (currentStep() !== "wide") openPanel(null);
  };
  const flashed = blockFlash
    ? {
        keys: new Set(
          entries.filter((entry) => matches(blockFlash.mention, entry)).map((entry) => entry.key),
        ),
        nonce: blockFlash.nonce,
      }
    : null;
  // Only blocks on days some link names are compared, all of them once a link names a
  // class or a span.
  const spans = (mention: Mention) => mention.from !== null || mention.until !== null;
  const mentionedDates = new Set(mentions.filter((one) => !spans(one)).flatMap((one) => one.days));
  const anyClass = mentions.some((mention) => isEvery(mention) || spans(mention));
  const noted = new Set(
    entries
      .filter(
        (entry) =>
          (anyClass || (entry.meeting.date !== null && mentionedDates.has(entry.meeting.date))) &&
          mentions.some((mention) => matches(mention, entry)),
      )
      .map((entry) => entry.key),
  );

  let overlay = null;
  if (!hasTimetables) {
    overlay = (
      <EmptyState
        title={m.empty_title({ name: profiles.activeName })}
        text={m.empty_text()}
        action={
          profiles.locked ? null : (
            <Button className="w-full short:w-auto" onClick={() => setPicking("add")}>
              {m.empty_add()}
            </Button>
          )
        }
      />
    );
  } else if (view === "week" && entries.length === 0) {
    const next = nextWeekWithEntries(timetables, dates.dates, weekStart);
    overlay = (
      <EmptyState
        title={m.week_empty_title()}
        text={
          // A weekly class outside Mon-Fri has no single date.
          next
            ? next.first.date
              ? m.week_empty_next({ date: dateLabel(next.first.date) })
              : m.week_empty_next_week({ date: shortDate(startOfISOWeek(next.start)) })
            : m.week_empty_none()
        }
        action={
          next && (
            <Button
              variant="secondary"
              className="w-full short:w-auto"
              onClick={() => pickWeek(next.start, columnOf(next.first.day, next.first))}
            >
              {m.week_empty_jump({ date: shortDate(startOfISOWeek(next.start)) })}
            </Button>
          )
        }
      />
    );
  }

  const narrow = step === "narrow";
  const weekNav = (
    <WeekNav
      value={weekStart}
      onChange={pickWeek}
      onToday={pickToday}
      atToday={atToday}
      step={step}
      className={narrow ? "w-full justify-between" : undefined}
    />
  );
  const weekFilter = <WeekFilterSwitch value={filter} onChange={setFilter} />;
  // From compact on one cell holds both, the other view's `invisible`: a second
  // header row in one view alone would move the hours.
  // The same elements on every step: built anew, the open week picker would be gone.
  const weekControl = (
    <div className={narrow ? "contents" : "grid items-center *:col-start-1 *:row-start-1"}>
      {(view === "week" || !narrow) && (
        <div className={cn(view !== "week" && "invisible")}>{weekNav}</div>
      )}
      {(view !== "week" || !narrow) && (
        <div className={cn(view === "week" && "invisible")}>{weekFilter}</div>
      )}
    </div>
  );

  const profileMenu = (
    <Suspense fallback={<ProfileTriggerFallback name={profiles.activeName} />}>
      <ProfileMenu
        profiles={profiles.profiles}
        activeName={profiles.activeName}
        dates={dates.dates}
        catalog={catalog}
        ownCatalog={isOwnCatalog(sources.url)}
        onSelect={profiles.select}
        onOpenAdd={() => setPicking("new-profile")}
        onRename={profiles.rename}
        onDuplicate={profiles.duplicate}
        onRemove={watchedProfiles.remove}
        onOpenImport={() => setImporting(true)}
      />
    </Suspense>
  );

  const lock = step === "narrow" && (
    <LockButton locked={profiles.locked} onToggle={profiles.toggleLock} />
  );
  const openCategory = shownPanel === "groups" ? categoryOf(category, timetables) : null;
  const header =
    shownPanel === "notes"
      ? {
          title: m.notes_title(),
          actions: (
            <Suspense fallback={null}>
              <NotesActions notes={notes} now={() => notesNow.current} onChange={setNotes} />
            </Suspense>
          ),
        }
      : openCategory
        ? {
            title:
              openCategory.category === null
                ? m.tree_no_group_title()
                : m.tree_category({ category: openCategory.category }),
            subtitle: openCategory.timetableName,
            actions: lock,
            onBack: () => setCategory(null),
          }
        : {
            title: m.panel_groups(),
            actions: (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={profiles.locked}
                  aria-label={m.profile_add_timetables()}
                  title={m.profile_add_timetables()}
                  onClick={() => setPicking("add")}
                >
                  <Plus />
                </Button>
                {lock}
              </>
            ),
          };
  const panelBody =
    shownPanel === "groups" ? (
      <GroupTree
        profileName={profiles.activeName}
        timetables={timetables}
        locked={profiles.locked}
        catalog={catalog}
        online={online}
        catalogIgnored={sources.mode === "ignore"}
        catalogAnswer={catalogAnswer}
        category={category}
        onCategory={setCategory}
        onSetEnabled={profiles.setEnabled}
        kept={kept}
        onKept={setKept}
        updating={updating}
        editing={editing !== null}
        adding={picking === "add"}
        onUpdate={setUpdating}
        onRename={profiles.renameTimetable}
        onRemove={watchedProfiles.removeTimetable}
        onEdit={setEditing}
        onAddTimetables={() => setPicking("add")}
        onToggleLock={profiles.toggleLock}
        onHighlight={highlightGroup}
        flash={flash}
      />
    ) : (
      <NotesSection
        ref={notesHandle}
        notes={notes}
        onChange={setNotes}
        onLeave={() => gridRef.current?.focus()}
        timetables={timetables}
        profiles={profiles.profiles}
        activeName={profiles.activeName}
        dates={dates.dates}
        today={now}
        onJump={jumpToMention}
        onShowGroup={(entry) =>
          jumpToGroup({ timetableName: entry.timetableName, index: entry.index })
        }
        onSelectProfile={profiles.select}
        reveal={noteReveal}
      />
    );

  return (
    <OverridesContext value={overrides}>
      <AppShell
        title={m.app_title()}
        brand={
          <HeaderBrand
            step={step}
            profile={profileMenu}
            locked={profiles.locked}
            onToggleLock={profiles.toggleLock}
            welcome={welcome}
          />
        }
        actions={
          <HeaderActions
            step={step}
            locked={profiles.locked}
            onToggleLock={profiles.toggleLock}
            panel={panel}
            onPanel={openPanel}
            settings={settings.open}
            onSettings={() => settings.toggle()}
            welcome={welcome}
          />
        }
        toasterLabel={m.app_toasts()}
      >
        {!welcome && (
          <>
            <Views
              value={view}
              onValueChange={setView}
              items={[
                { value: "week", label: m.view_week() },
                { value: "general", label: m.view_general() },
              ]}
              label={m.view_label()}
            />
            <ViewControls
              narrow={
                <DayToggle
                  value={day}
                  onChange={pickDay}
                  weekStart={view === "week" ? weekStart : null}
                />
              }
            >
              {weekControl}
            </ViewControls>
          </>
        )}
        <div
          ref={gridRef}
          tabIndex={-1}
          onClickCapture={blockFocus.onPressCapture}
          onKeyDownCapture={blockFocus.onPressCapture}
          className="flex min-h-0 min-w-0 flex-1 flex-col p-4 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] outline-none compact:p-6 compact:pr-[max(1.5rem,env(safe-area-inset-right))] compact:pl-[max(1.5rem,env(safe-area-inset-left))] short:py-3"
        >
          {welcome ? (
            <Welcome
              onCatalog={() => setPicking("add")}
              onImport={() => setImporting(true)}
              onEmpty={() => {
                const name = addEmptyTimetable();
                // At once: the render without the welcome would open the notes instead.
                if (name) openPanel("groups", { motion: false });
              }}
            />
          ) : (
            <TimetableGrid
              entries={entries}
              shortest={shortestMinutes(timetables, entries)}
              week={week}
              step={step}
              short={short}
              overlay={overlay}
              highlight={(step === "wide" ? highlight : null) ?? categoryHighlight}
              actions={actions}
              selectedDay={day}
              onSelectDay={pickDay}
              noted={noted}
              flash={flashed}
              onSwipeWeek={
                view === "week" && step !== "wide"
                  ? (direction, nextDay) => pickWeek(addWeeks(weekStart, direction), nextDay)
                  : undefined
              }
            />
          )}
        </div>

        <PanelGroup
          open={panel !== null}
          onClose={() => {
            openPanel(null);
            // Opened by N: no button to give the focus back to.
            if (panel === "notes" && notesByKey) gridRef.current?.focus({ preventScroll: true });
          }}
          {...header}
          initialFocus={!(panel === "notes" && notesByKey)}
          width={PANEL_WIDTHS[shownPanel]}
          storageKey={`tt.width.${shownPanel}.v1`}
          closeLabel={m.panel_close()}
          backLabel={m.panel_back()}
          resizeLabel={m.panel_width()}
        >
          <Suspense fallback={null}>{panelBody}</Suspense>
        </PanelGroup>

        <Suspense fallback={null}>
          {/* Outside the panels: they open without one, the import dialog even
              before a profile holds anything. */}
          <Settings state={settings} {...dataProps} />
          <AppDialogs
            profiles={watchedProfiles}
            catalog={offerCatalog}
            catalogOffline={catalogOffline}
            catalogSearching={online && catalogSearching}
            catalogUnreachable={catalogOffline || catalogUnreachable}
            picking={picking}
            onPickingChange={setPicking}
            updating={updating}
            onUpdatingChange={setUpdating}
            importing={importing}
            onImportingChange={setImporting}
            linkPayload={linkPayload}
            onLinkPayloadChange={setLinkPayload}
            editing={editing}
            onEditingChange={setEditing}
            copying={copying}
            onCopyingChange={setCopying}
            onAddEmpty={addEmptyTimetable}
            onRefreshCatalog={() => refreshCatalog()}
          />
          <SubjectInfoDialog info={subjectInfo} onClose={() => setSubjectInfo(null)} />
          <UpdatePrompt />
        </Suspense>
      </AppShell>
    </OverridesContext>
  );
}

function categoryOf(
  category: CategoryRef | null,
  timetables: ReturnType<typeof useProfiles>["timetables"],
): CategoryRef | null {
  if (!category) return null;
  const timetable = timetables.find((one) => one.name === category.timetableName);
  const found =
    timetable && categoriesOf(timetable.subjects).some((one) => one.category === category.category);
  return found ? category : null;
}

function categoryLit(
  category: CategoryRef | null,
  timetables: ReturnType<typeof useProfiles>["timetables"],
  shown: boolean,
): Highlight | null {
  if (!category || !shown) return null;
  const timetable = timetables.find((one) => one.name === category.timetableName);
  const node = timetable
    ? categoriesOf(timetable.subjects).find((one) => one.category === category.category)
    : undefined;
  if (!node) return null;
  return {
    timetableName: category.timetableName,
    indexes: node.groups.flatMap((group) => group.indexes),
  };
}

// One row on short screens: the grid has room for about 100px there.
function EmptyState({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action: React.ReactNode;
}) {
  return (
    <div className="flex max-w-xs animate-in flex-col items-center gap-4 rounded-[10px] bg-background/80 p-4 text-center backdrop-blur-sm duration-560 ease-out fade-in-0 wrap-anywhere zoom-in-95 short:max-w-2xl short:flex-row short:p-2 short:text-left">
      <span className="flex size-9 items-center justify-center rounded-md bg-secondary short:hidden">
        <CalendarDays className="size-4" />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold text-balance">{title}</h2>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      {action}
    </div>
  );
}

const RISE = "animate-in fade-in-0 slide-in-from-bottom-2 duration-500 ease-out fill-mode-both";

function Welcome({
  onCatalog,
  onImport,
  onEmpty,
}: {
  onCatalog: () => void;
  onImport: () => void;
  onEmpty: () => void;
}) {
  return (
    <div className="flex flex-1 items-center justify-center">
      <div className="flex w-full max-w-sm flex-col items-center gap-6 text-center">
        <span className="flex size-10 animate-in items-center justify-center rounded-md bg-red text-red-foreground duration-500 ease-out fade-in-0 zoom-in-50 spin-in-12">
          <CalendarDays className="size-5" />
        </span>
        <div className={cn("flex flex-col gap-2 delay-100", RISE)}>
          <h2 className="text-base font-semibold">{m.welcome_title()}</h2>
          <p className="text-sm text-muted-foreground">{m.welcome_text()}</p>
        </div>
        <div className={cn("flex w-full flex-col gap-2 delay-200", RISE)}>
          <Button className="w-full" onClick={onCatalog}>
            {m.welcome_catalog()}
          </Button>
          <Button variant="secondary" className="w-full" onClick={onImport}>
            {m.welcome_import()}
          </Button>
          <Button variant="ghost" className="w-full" onClick={onEmpty}>
            {m.welcome_empty()}
          </Button>
        </div>
      </div>
    </div>
  );
}

function placeCaret(pending: { current: PendingCaret }, handle: NotesHandle | null) {
  const at = pending.current;
  if (at === null || !handle) return;
  pending.current = null;
  handle.edit(at === "end" ? undefined : at);
}

function isNotesShortcut(event: KeyboardEvent): boolean {
  if (event.key !== "n" && event.key !== "N") return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.isComposing || event.repeat || event.defaultPrevented) return false;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return true;
  if (target.isContentEditable) return false;
  return !target.closest(
    "input, textarea, select, [role=dialog], [role=alertdialog], [role=menu], [role=listbox]",
  );
}
