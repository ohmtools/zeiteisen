import { useEffect, useRef } from "react";
import { cn } from "cn";
import { m } from "@/i18n";
import { groupName } from "@/lib/primitives/group";
import {
  stateOf,
  type CategoryNode,
  type GroupNode,
  type SelectionState,
} from "@/lib/primitives/tree";
import type { Subjects } from "@/lib/primitives/subject";
import type { TimetableSubjectExtra } from "@/lib/primitives/timetable";

type CellProps = {
  group: GroupNode;
  state: SelectionState;
  locked?: boolean;
  flashing?: boolean;
  onHighlight?: (on: boolean) => void;
  onToggle: () => void;
};

export function GroupCell({
  group,
  state,
  locked,
  flashing = false,
  onHighlight,
  onToggle,
}: CellProps) {
  const name = group.group ? groupName(group.group) : m.tree_all_ungrouped();
  const ref = useRef<HTMLButtonElement>(null);
  const shown = useRef(false);
  useEffect(() => {
    const fresh = !shown.current;
    shown.current = true;
    if (!flashing) return;
    const still = fresh || matchMedia("(prefers-reduced-motion: reduce)").matches;
    ref.current?.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  }, [flashing]);

  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        "flex h-[30px] min-w-0 items-center justify-center overflow-hidden rounded-md border border-transparent font-mono text-(length:--cell-font) transition-[background-color,border-color,color,box-shadow,scale] duration-200 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring not-disabled:active:scale-95 disabled:cursor-not-allowed",
        state === "all" &&
          "bg-background font-semibold text-foreground shadow-sm dark:border-input dark:bg-input/30",
        state === "partial" && "border-dashed border-muted-foreground/50 text-foreground",
        state === "none" && "text-muted-foreground hover:text-foreground",
        group.indexes.length === 0 && "opacity-40",
        // Inset: outside the cell it would be clipped.
        flashing && "z-10 ring-2 ring-foreground ring-inset motion-safe:animate-pulse",
      )}
      disabled={locked || group.indexes.length === 0}
      aria-pressed={state === "partial" ? "mixed" : state === "all"}
      aria-label={name}
      title={name}
      onClick={onToggle}
      // A tap focuses the button too (iPad Safari) and would dim the grid.
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) onHighlight?.(true);
      }}
      onBlur={() => onHighlight?.(false)}
    >
      <span className={cn("truncate px-0.5", !group.group && "font-sans text-sm")}>
        {group.group ? group.group.index : m.tree_all_classes()}
      </span>
    </button>
  );
}

// n equal columns and nothing else (no gap, margin or scroll container): each
// cell covers exactly the slice `isOverlapping` computes. After a change look at
// categories 1, 2, 3, 6 and 12 stacked, at 360 and 1440 px.
export function GroupRuler({
  category,
  subjects,
  labelledBy,
  locked,
  flashIndex,
  onHighlight,
  onToggle,
}: {
  category: CategoryNode;
  subjects: Subjects<TimetableSubjectExtra>;
  labelledBy: string;
  locked: boolean;
  flashIndex: number | null;
  onHighlight: (indexes: readonly number[] | null) => void;
  onToggle: (group: GroupNode) => void;
}) {
  const n = category.groups.length;
  return (
    <div
      className="grid rounded-lg bg-muted p-[3px]"
      role="group"
      aria-labelledby={labelledBy}
      // Read by position: disabled cells (a locked profile) get no pointer
      // events.
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        const box = event.currentTarget.getBoundingClientRect();
        const slice = Math.floor(((event.clientX - box.left) / box.width) * n);
        const group = category.groups[Math.max(0, Math.min(n - 1, slice))];
        onHighlight(group.indexes.length > 0 ? group.indexes : null);
      }}
      onPointerLeave={() => onHighlight(null)}
      style={
        {
          containerType: "inline-size",
          gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
          // Two digits are about 1.2em wide; `cqw` is 1% of the row.
          "--cell-font": `clamp(0.5625rem, ${(100 / n) * 0.3}cqw, 0.875rem)`,
        } as React.CSSProperties
      }
    >
      {category.groups.map((group) => (
        <GroupCell
          key={group.group?.index ?? "none"}
          group={group}
          state={stateOf(subjects, group.indexes)}
          locked={locked}
          flashing={flashIndex !== null && group.indexes.includes(flashIndex)}
          onHighlight={(on) => onHighlight(on ? group.indexes : null)}
          onToggle={() => onToggle(group)}
        />
      ))}
    </div>
  );
}
