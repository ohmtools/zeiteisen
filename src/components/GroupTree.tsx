import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Download,
  Link,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Square,
  SquareCheck,
  SquareMinus,
  Unlink,
  WifiOff,
} from "lucide-react";
import { cn } from "cn";
import { getLocale, m } from "@/i18n";
import { toast } from "@/lib/ohmtools/toast";
import { slideIn } from "@/lib/ohmtools/motion";
import { useSlideOnChange } from "@/hooks/useSlideOnChange";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { GroupRuler } from "@/components/GroupCell";
import { TimetableDialog } from "@/components/TimetableDialog";
import type { EditRequest } from "@/components/SubjectEditor";
import type { Catalog } from "@/lib/primitives/catalog";
import { groupName, type GroupCategory } from "@/lib/primitives/group";
import { sameName } from "@/lib/primitives/name";
import type { ProfileName } from "@/lib/primitives/profile";
import type { Subject, Subjects } from "@/lib/primitives/subject";
import {
  type Timetable,
  type TimetableName,
  type TimetableSubjectExtra,
} from "@/lib/primitives/timetable";
import {
  buildTree,
  stateOf,
  type CategoryNode,
  type GroupNode,
  type TimetableNode,
} from "@/lib/primitives/tree";
import { Warn, warningsFor } from "@/lib/primitives/warnings";
import { catalogStatus, type CatalogAnswer, type CatalogStatus } from "@/lib/catalogStatus";
import { downloadTimetable } from "@/lib/download";
import { catchLostFocus, focusAfterDialog } from "@/lib/focus";
import {
  categoryState,
  groupKey,
  toggleCategory,
  toggleGroup,
  usedGroups,
  type Kept,
  type Toggle,
  keptPrefix,
} from "@/lib/groupToggle";
import type { Highlight, SubjectRef } from "@/lib/link";
import { datesByClock, datesLabel, dayName, rhythmShort, slotShort } from "@/lib/subjects";
import { warningLines } from "@/lib/warnings";

// `category` null: the subjects without a group.
export type CategoryRef = { timetableName: TimetableName; category: GroupCategory | null };

type Props = {
  profileName: ProfileName;
  timetables: Timetable[];
  locked: boolean;
  catalog: Catalog;
  online: boolean;
  catalogIgnored: boolean;
  catalogAnswer: CatalogAnswer;
  category: CategoryRef | null;
  onCategory: (category: CategoryRef | null) => void;
  onSetEnabled: (name: TimetableName, indexes: number[], enabled: boolean) => void;
  kept: ReadonlyMap<string, Kept>;
  onKept: (kept: ReadonlyMap<string, Kept>) => void;
  updating: TimetableName | null;
  editing: boolean;
  adding: boolean;
  onUpdate: (name: TimetableName) => void;
  onRename: (from: TimetableName, to: string) => void;
  onRemove: (name: TimetableName) => void;
  onEdit: (request: EditRequest) => void;
  onAddTimetables: () => void;
  onToggleLock: () => void;
  onHighlight?: (highlight: Highlight | null) => void;
  flash?: (SubjectRef & { nonce: number }) | null;
};

export type Flash = NonNullable<Props["flash"]>;

function saveTimetable(timetable: Timetable) {
  downloadTimetable(timetable);
  toast.success(m.toast_timetable_saved());
}

// What a button is found by once its section or view was built anew.
const categoryKey = (name: TimetableName, category: GroupCategory | null) => `${name}\n${category}`;
const updateKey = (name: TimetableName) => `${name}\nupdate`;
const addKey = "\nadd";
const editKey = (index: number) => `edit\n${index}`;
const subjectKey = (subject: Subject) => `${subject.name}\n${subject.kind.join(", ")}`;

const STATUS_TEXT: Record<CatalogStatus, () => string> = {
  own: m.tree_status_own,
  current: m.tree_status_current,
  update: m.tree_status_update,
  gone: m.tree_status_gone,
  loading: m.tree_status_loading,
  unreachable: m.tree_status_unreachable,
  ignored: m.tree_status_ignored,
};

const STATUS_ICON = {
  own: Unlink,
  current: Link,
  update: Link,
  gone: Unlink,
  loading: Link,
  unreachable: WifiOff,
  ignored: Link,
};

export function GroupTree({
  profileName,
  timetables,
  locked,
  catalog,
  online,
  catalogIgnored,
  catalogAnswer,
  category,
  onCategory,
  onSetEnabled,
  kept,
  onKept,
  updating,
  editing,
  adding,
  onUpdate,
  onRename,
  onRemove,
  onEdit,
  onAddTimetables,
  onToggleLock,
  onHighlight,
  flash = null,
}: Props) {
  const tree = buildTree(timetables);
  const keptOf = (name: TimetableName) => {
    const prefix = keptPrefix(profileName, name);
    return new Map(
      [...kept]
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, value]) => [key.slice(prefix.length), value]),
    );
  };
  const apply = (name: TimetableName, toggle: Toggle) => {
    if (toggle.indexes.length > 0) onSetEnabled(name, toggle.indexes, toggle.enabled);
    const next = new Map(kept);
    for (const [key, value] of toggle.kept) {
      if (value) next.set(keptPrefix(profileName, name) + key, value);
      else next.delete(keptPrefix(profileName, name) + key);
    }
    onKept(next);
  };
  const highlight = (name: TimetableName) => (indexes: readonly number[] | null) =>
    onHighlight?.(indexes ? { timetableName: name, indexes } : null);
  const [managing, setManaging] = useState<TimetableName | null>(null);
  if (managing !== null && (locked || !timetables.some((one) => one.name === managing))) {
    setManaging(null);
  }

  const openNode = category && tree.find((node) => node.timetable.name === category.timetableName);
  const openCategory = openNode?.categories.find((one) => one.category === category?.category);

  const toggleGroupOf = (node: TimetableNode) => (group: GroupNode) =>
    apply(
      node.timetable.name,
      toggleGroup(node.timetable.subjects, group, keptOf(node.timetable.name).get(groupKey(group))),
    );
  const viewRef = useRef<HTMLDivElement>(null);
  useSlideOnChange(openNode && openCategory ? 1 : 0, (direction) => {
    if (viewRef.current) slideIn(viewRef.current, direction, { distance: 32 });
  });

  const button = (key: string) =>
    [...(viewRef.current?.querySelectorAll<HTMLElement>("[data-focus-key]:enabled") ?? [])].find(
      (one) => one.dataset.focusKey === key,
    ) ?? null;
  // What had the focus may go with the action: it stays in the panel.
  const catchFocus = () =>
    catchLostFocus(
      () => viewRef.current,
      () => null,
    );
  const openKey =
    openNode && openCategory ? categoryKey(openNode.timetable.name, openCategory.category) : null;
  const lastOpenKey = useRef(openKey);
  const onOpenKey = useEffectEvent((from: string | null) => {
    if (openKey !== null) catchFocus();
    // "Show in groups" closes the category too, with the focus on its block.
    else if (from !== null && flash === null) (button(from) ?? viewRef.current)?.focus();
  });
  useEffect(() => {
    if (openKey === lastOpenKey.current) return;
    onOpenKey(lastOpenKey.current);
    lastOpenKey.current = openKey;
  }, [openKey]);

  // Keys of the buttons for the focus as the open dialog closes, the first one there takes it.
  const backTo = useRef<((now: Timetable[]) => string[]) | null>(null);
  const dialogOpen = managing !== null || updating !== null || editing || adding;
  const onDialogClosed = useEffectEvent(() => {
    const keys = backTo.current?.(timetables);
    backTo.current = null;
    if (!keys) return;
    focusAfterDialog(
      () => viewRef.current,
      () => keys.map(button).find((one) => one !== null) ?? null,
    );
  });
  useEffect(() => {
    if (!dialogOpen) onDialogClosed();
  }, [dialogOpen]);
  const editClass = ({ name, subjects }: Timetable, index: number) => {
    const before = subjectKey(subjects.getSubject(index));
    backTo.current = (now) => {
      const left = now.find((one) => one.name === name)?.subjects;
      if (!left || left.length < subjects.length) return [before];
      return [editKey(index), subjectKey(left.getSubject(index)), before];
    };
    onEdit({ name, index });
  };

  if (openNode && openCategory) {
    return (
      <div
        ref={viewRef}
        role="group"
        aria-label={
          openCategory.category === null
            ? m.tree_no_group_title()
            : m.tree_category({ category: openCategory.category })
        }
        tabIndex={-1}
        className="flex flex-col outline-none"
      >
        <CategoryView
          node={openNode}
          category={openCategory}
          locked={locked}
          onToggle={toggleGroupOf(openNode)}
          onSetEnabled={(indexes, enabled) =>
            onSetEnabled(openNode.timetable.name, indexes, enabled)
          }
          onEdit={(index) => editClass(openNode.timetable, index)}
          onHighlight={highlight(openNode.timetable.name)}
        />
      </div>
    );
  }

  return (
    <div
      ref={viewRef}
      role="group"
      aria-label={m.panel_groups()}
      tabIndex={-1}
      className="flex flex-col outline-none"
    >
      <div className="flex flex-col divide-y">
        {/* Says so and unlocks (user decision). */}
        {locked && (
          <div className="flex flex-col gap-3 pt-2 pb-6">
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <Lock className="mt-0.5 size-4 shrink-0" />
              {m.tree_locked_text()}
            </p>
            <Button
              variant="secondary"
              className="self-start"
              onClick={() => {
                onToggleLock();
                catchFocus();
              }}
            >
              {m.groups_unlock()}
            </Button>
          </div>
        )}
        {tree.length === 0 ? (
          <div className="flex flex-col gap-4 py-6">
            <p className="text-sm text-muted-foreground">{m.tree_empty()}</p>
            <Button
              className="self-start"
              disabled={locked}
              data-focus-key={addKey}
              onClick={() => {
                backTo.current = () => [addKey];
                onAddTimetables();
              }}
            >
              <Plus data-icon="inline-start" />
              {m.profile_add_timetables()}
            </Button>
          </div>
        ) : (
          tree.map((node) => (
            <TimetableSection
              key={node.timetable.name}
              node={node}
              locked={locked}
              status={catalogStatus(node.timetable, catalog, {
                online,
                ignored: catalogIgnored,
                answer: catalogAnswer,
              })}
              kept={keptOf(node.timetable.name)}
              onApply={(toggle) => apply(node.timetable.name, toggle)}
              onToggle={toggleGroupOf(node)}
              onUpdate={() => {
                const { name } = node.timetable;
                backTo.current = () => [updateKey(name), name];
                onUpdate(name);
              }}
              onManage={() => {
                const { name } = node.timetable;
                backTo.current = () => [name];
                setManaging(name);
              }}
              onAdd={() => onEdit({ name: node.timetable.name, index: null })}
              onOpenCategory={(one) =>
                onCategory({ timetableName: node.timetable.name, category: one })
              }
              flash={flash?.timetableName === node.timetable.name ? flash : null}
              onHighlight={highlight(node.timetable.name)}
            />
          ))
        )}
      </div>

      <TimetableDialog
        name={managing}
        taken={(name) =>
          timetables.some((one) => one.name !== managing && sameName(one.name, name))
        }
        locked={locked}
        onClose={() => setManaging(null)}
        onRename={(to) => {
          if (!managing) return;
          onRename(managing, to);
          backTo.current = () => [to, managing];
        }}
        onRemove={() => {
          if (managing) onRemove(managing);
        }}
      />
    </div>
  );
}

type SectionProps = {
  node: TimetableNode;
  locked: boolean;
  status: CatalogStatus;
  kept: ReadonlyMap<string, Kept>;
  onApply: (toggle: Toggle) => void;
  onToggle: (group: GroupNode) => void;
  onUpdate: () => void;
  onManage: () => void;
  onAdd: () => void;
  onOpenCategory: (category: GroupCategory | null) => void;
  flash: Flash | null;
  onHighlight: (indexes: readonly number[] | null) => void;
};

function TimetableSection({
  node,
  locked,
  status,
  kept,
  onApply,
  onToggle,
  onUpdate,
  onManage,
  onAdd,
  onOpenCategory,
  flash,
  onHighlight,
}: SectionProps) {
  const { timetable } = node;
  const name = timetable.name;
  const warnings = warningsFor(timetable);
  const lines = warningLines(warnings.filter((w) => w.code !== Warn.EmptyCategory));
  const empty = new Set(
    warnings.flatMap((w) => (w.code === Warn.EmptyCategory ? [w.category] : [])),
  );
  const StatusIcon = STATUS_ICON[status];
  const id = useId();

  return (
    <section className="flex flex-col gap-4 py-6 first:pt-2">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="truncate text-sm font-semibold">{name}</h3>
          {/* One line on where it comes from (user decision). */}
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <StatusIcon className="size-3 shrink-0" />
            <span className="truncate">{STATUS_TEXT[status]()}</span>
          </span>
        </div>
        <div className="-mr-2 flex shrink-0">
          {status === "update" && !locked && (
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              data-focus-key={updateKey(name)}
              title={m.tree_update({ name })}
              aria-label={m.tree_update({ name })}
              onClick={onUpdate}
            >
              <RefreshCw />
              <span
                aria-hidden
                className="absolute top-1.5 right-1.5 size-2 animate-in rounded-full bg-red duration-500 ease-out zoom-in-0"
              />
            </Button>
          )}
          {!locked && (
            <Button
              variant="ghost"
              size="icon"
              data-focus-key={name}
              title={m.tree_manage({ name })}
              aria-label={m.tree_manage({ name })}
              onClick={onManage}
            >
              <Pencil />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            title={m.tree_download({ name })}
            aria-label={m.tree_download({ name })}
            onClick={() => saveTimetable(timetable)}
          >
            <Download />
          </Button>
        </div>
      </div>

      {node.categories.map((category) => {
        const labelId = `${id}-${category.category ?? "none"}`;
        return (
          <div key={category.category ?? "none"} className="flex flex-col gap-2">
            <div className="-mr-2 flex items-center gap-1">
              <span id={labelId} className="min-w-0 flex-1 truncate text-sm font-medium">
                {category.category === null
                  ? m.tree_no_group_title()
                  : m.tree_category({ category: category.category })}
              </span>
              <CategoryToggle
                category={category}
                state={categoryState(timetable.subjects, category)}
                locked={locked}
                onToggle={() => onApply(toggleCategory(timetable.subjects, category, kept))}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                data-focus-key={categoryKey(name, category.category)}
                aria-label={
                  category.category === null
                    ? m.tree_pick_ungrouped()
                    : m.tree_pick({ category: category.category })
                }
                title={
                  category.category === null
                    ? m.tree_pick_ungrouped()
                    : m.tree_pick({ category: category.category })
                }
                onClick={() => onOpenCategory(category.category)}
              >
                <ChevronRight />
              </Button>
            </div>
            <GroupRuler
              category={category}
              subjects={timetable.subjects}
              labelledBy={labelId}
              locked={locked}
              flashIndex={flash?.index ?? null}
              onHighlight={onHighlight}
              onToggle={onToggle}
            />
            <PartialHint category={category} subjects={timetable.subjects} />
            {empty.has(category.category) && (
              <WarningLine>
                {category.category === null ? m.tree_subject_none() : m.tree_category_empty()}
              </WarningLine>
            )}
          </div>
        );
      })}

      {lines.length > 0 && (
        <ul className="flex flex-col gap-2">
          {lines.map((line) => (
            <li key={line.key}>
              <WarningLine>{line.text}</WarningLine>
            </li>
          ))}
        </ul>
      )}

      {!locked && (
        <Button
          variant="ghost"
          className="-ml-2.5 self-start px-2.5 text-muted-foreground"
          onClick={onAdd}
        >
          <Plus data-icon="inline-start" />
          {m.tree_add_subject_short()}
        </Button>
      )}
    </section>
  );
}

function PartialHint({
  category,
  subjects,
}: {
  category: CategoryNode;
  subjects: Subjects<TimetableSubjectExtra>;
}) {
  const partial = category.groups
    .filter((group) => group.group && stateOf(subjects, group.indexes) === "partial")
    .map((group) => groupName(group.group!));
  if (partial.length === 0) return null;
  const list = new Intl.ListFormat(getLocale(), { type: "conjunction" }).format(partial);
  return <p className="text-xs text-muted-foreground">{m.tree_partial({ groups: list })}</p>;
}

function WarningLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-xs text-warning">
      <AlertTriangle className="size-4 shrink-0" />
      <span className="wrap-anywhere">{children}</span>
    </p>
  );
}

function CategoryToggle({
  category,
  state,
  locked,
  onToggle,
}: {
  category: CategoryNode;
  state: ReturnType<typeof categoryState>;
  locked: boolean;
  onToggle: () => void;
}) {
  if (category.category === null || usedGroups(category).length < 2) return null;
  const label =
    state === "all"
      ? m.tree_deselect_all({ category: category.category })
      : m.tree_select_all({ category: category.category });
  const Icon = state === "all" ? SquareCheck : state === "some" ? SquareMinus : Square;
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      disabled={locked}
      aria-pressed={state === "some" ? "mixed" : state === "all"}
      title={label}
      aria-label={label}
      onClick={onToggle}
    >
      <Icon />
    </Button>
  );
}

type SubjectRow = {
  key: string;
  name: string;
  kinds: string;
  groups: { group: GroupNode; indexes: number[] }[];
};

function subjectRows(
  category: CategoryNode,
  subjects: Subjects<TimetableSubjectExtra>,
): SubjectRow[] {
  const rows = new Map<string, SubjectRow>();
  for (const group of category.groups) {
    for (const index of group.indexes) {
      const subject = subjects.getSubject(index);
      const kinds = subject.kind.join(", ");
      const key = subjectKey(subject);
      const row = rows.get(key) ?? { key, name: subject.name, kinds, groups: [] };
      const at = row.groups.find((one) => one.group === group);
      if (at) at.indexes.push(index);
      else row.groups.push({ group, indexes: [index] });
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort(
    (a, b) => a.name.localeCompare(b.name, getLocale()) || a.kinds.localeCompare(b.kinds),
  );
}

function CategoryView({
  node,
  category,
  locked,
  onToggle,
  onSetEnabled,
  onEdit,
  onHighlight,
}: {
  node: TimetableNode;
  category: CategoryNode;
  locked: boolean;
  onToggle: (group: GroupNode) => void;
  onSetEnabled: (indexes: number[], enabled: boolean) => void;
  onEdit: (index: number) => void;
  onHighlight: (indexes: readonly number[] | null) => void;
}) {
  const { timetable } = node;
  const { subjects } = timetable;
  const id = useId();
  const [query, setQuery] = useState("");
  const rows = subjectRows(category, subjects).filter((row) =>
    `${row.name} ${row.kinds}`
      .toLocaleLowerCase(getLocale())
      .includes(query.trim().toLocaleLowerCase(getLocale())),
  );
  const grouped = category.category !== null;

  return (
    <div className="flex flex-col gap-4 pb-2">
      <div className="flex flex-col gap-2">
        <span id={id} className="text-sm font-medium">
          {m.tree_groups()}
        </span>
        <GroupRuler
          category={category}
          subjects={subjects}
          labelledBy={id}
          locked={locked}
          flashIndex={null}
          onHighlight={onHighlight}
          onToggle={onToggle}
        />
        <PartialHint category={category} subjects={subjects} />
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          className="pl-9"
          value={query}
          placeholder={m.tree_search({ example: rows[0]?.name ?? "SDS" })}
          aria-label={m.tree_search_label()}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="-mx-2 flex flex-col">
        {rows.map((row) => (
          <SubjectFold
            key={row.key}
            row={row}
            subjects={subjects}
            grouped={grouped}
            locked={locked}
            onSetEnabled={onSetEnabled}
            onEdit={onEdit}
          />
        ))}
      </div>
    </div>
  );
}

function SubjectFold({
  row,
  subjects,
  grouped,
  locked,
  onSetEnabled,
  onEdit,
}: {
  row: SubjectRow;
  subjects: Subjects<TimetableSubjectExtra>;
  grouped: boolean;
  locked: boolean;
  onSetEnabled: (indexes: number[], enabled: boolean) => void;
  onEdit: (index: number) => void;
}) {
  const [others, setOthers] = useState(false);
  const enabled = (index: number) => subjects.getExtra(index).enabled;
  const used = row.groups.filter((one) => one.indexes.some(enabled));
  const rest = row.groups.filter((one) => !one.indexes.some(enabled));
  const problem = !grouped
    ? null
    : used.length > 1
      ? m.tree_subject_multi()
      : used.length === 0
        ? m.tree_subject_none()
        : null;
  const only = (group: { indexes: number[] }) => {
    const off = row.groups.filter((one) => one !== group).flatMap((one) => one.indexes);
    if (off.length > 0) onSetEnabled(off, false);
    if (!group.indexes.some(enabled)) onSetEnabled(group.indexes, true);
  };
  const shown = others ? [...used, ...rest] : used.length > 0 ? used : rest;
  const fold = useRef<HTMLDivElement>(null);
  const othersButton = useRef<HTMLButtonElement>(null);
  const switchClass = (index: number, on: boolean) => {
    onSetEnabled([index], on);
    // A group with nothing on leaves the list, checkbox and all.
    if (fold.current?.contains(document.activeElement)) {
      catchLostFocus(
        () => fold.current,
        () => othersButton.current,
      );
    }
  };
  return (
    // A closing dialog moves the focus on when it finds it in something `data-closed`.
    <Collapsible ref={fold} data-closed={undefined}>
      <CollapsibleTrigger
        data-focus-key={row.key}
        className="group flex min-h-9 w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-data-panel-open:rotate-90" />
        <span className="min-w-0 flex-1 leading-6 wrap-anywhere">
          <b className="mr-1 font-semibold">{row.name}</b>{" "}
          <span className="whitespace-nowrap text-muted-foreground">{row.kinds}</span>
        </span>
        {grouped && used.length > 0 && (
          // Twelve groups of category 12 on one line overflowed the panel.
          <span className="flex max-w-1/2 flex-wrap justify-end gap-1 py-px">
            {used.map(({ group }) => (
              <span
                key={groupKey(group)}
                className={cn(
                  "rounded-sm border px-1.5 font-mono text-xs leading-5",
                  problem ? "border-warning text-warning" : "border-transparent bg-secondary",
                )}
              >
                {groupKey(group)}
              </span>
            ))}
          </span>
        )}
      </CollapsibleTrigger>
      <CollapsibleContent className="flow-root h-(--collapsible-panel-height) overflow-x-visible overflow-y-clip transition-[height] duration-560 ease-out data-ending-style:h-0 data-ending-style:duration-400 data-starting-style:h-0">
        <div className="mb-2 ml-4 flex flex-col gap-1 border-l pr-2 pl-4">
          {problem && <WarningLine>{problem}</WarningLine>}
          {shown.map((one, i) => (
            <div
              key={groupKey(one.group)}
              className={cn(
                "flex flex-col",
                others && i === used.length && i > 0 && "mt-2 border-t pt-2",
              )}
            >
              {grouped && (
                <div className="flex h-9 items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    {m.subject_group({ group: groupKey(one.group) })}
                  </span>
                  {!locked && row.groups.length > 1 && (
                    <Button variant="secondary" size="sm" onClick={() => only(one)}>
                      {m.tree_only_this()}
                    </Button>
                  )}
                </div>
              )}
              {/* One row per entry, never merged (user decision): the time tells a class
                  listed twice apart. */}
              {one.indexes.map((index) => {
                const subject = subjects.getSubject(index);
                return (
                  <div key={index} className="flex min-h-9 items-center gap-3">
                    <label className="flex min-w-0 flex-1 items-center gap-3">
                      <Checkbox
                        checked={enabled(index)}
                        disabled={locked}
                        onCheckedChange={(checked) => switchClass(index, checked === true)}
                      />
                      <span
                        className={cn(
                          "min-w-0 py-1 font-mono text-xs wrap-break-word",
                          !enabled(index) && "text-muted-foreground",
                        )}
                      >
                        {classLine(subject)}
                      </span>
                    </label>
                    {!locked && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="-mr-2"
                        data-focus-key={editKey(index)}
                        title={m.tree_edit_subject({
                          subject: `${row.name} ${classLine(subject)}`,
                        })}
                        aria-label={m.tree_edit_subject({
                          subject: `${row.name} ${classLine(subject)}`,
                        })}
                        onClick={() => onEdit(index)}
                      >
                        <Pencil />
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
          {grouped && used.length > 0 && rest.length > 0 && (
            <Button
              ref={othersButton}
              variant="ghost"
              className="-ml-2.5 self-start px-2.5 text-muted-foreground"
              onClick={() => setOthers(!others)}
            >
              {others ? (
                <ChevronUp data-icon="inline-start" />
              ) : (
                <ChevronDown data-icon="inline-start" />
              )}
              {others ? m.tree_others_hide() : m.tree_others_show({ count: rest.length })}
            </Button>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function classLine(subject: ReturnType<Subjects<TimetableSubjectExtra>["getSubject"]>): string {
  const { repeat } = subject;
  if (repeat.type === "I") {
    return [datesLabel(repeat.dates, slotShort), datesByClock(repeat.dates)[0].location]
      .filter(Boolean)
      .join(" · ");
  }
  return [`${dayName(repeat.day)} ${slotShort(repeat)}`, rhythmShort(repeat), repeat.location]
    .filter(Boolean)
    .join(" · ");
}
