/** In minutes since midnight */
export interface Span {
  start: number;
  end: number;
}

/** What the grid draws in a column: one meeting, or several collected where there is no room */
export interface Block<M extends Span> extends Span {
  meetings: M[];
  /** From the left, 0 the first; all are 1/`lanes` of the column wide. */
  lane: number;
  lanes: number;
}

/** A shorter class takes as much room, or nobody could read or press it. */
const SHORTEST = 15;

/** In minutes, what it takes in the grid */
export const lengthOf = ({ start, end }: Span) =>
  Math.max(end - start, SHORTEST);

export const endOf = (span: Span) => span.start + lengthOf(span);

/** In px, for text of 16 px or less; it grows with larger text. */
const NARROWEST = 48;

/** Each in the leftmost lane that is free; what overlaps, also through others, is one cluster. */
function clustersOf<M extends Span>(meetings: M[]) {
  const clusters: { meeting: M; lane: number }[][] = [];
  let ends: number[] = [];
  for (const meeting of meetings.toSorted(
    (one, other) => one.start - other.start || other.end - one.end,
  )) {
    const isFree = (end: number) => end <= meeting.start;
    if (ends.every(isFree)) {
      clusters.push([]);
      ends = [];
    }
    const free = ends.findIndex(isFree);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = endOf(meeting);
    clusters.at(-1)!.push({ meeting, lane });
  }
  return clusters;
}

/** The blocks of one day in a column of `width` px, by start and lane. `rem`: the text size in px */
export function blocksOf<M extends Span>(
  meetings: M[],
  width: number,
  rem = 16,
): Block<M>[] {
  const narrowest = NARROWEST * Math.max(1, rem / 16);
  const fitting = Math.max(1, Math.floor(width / narrowest));
  return clustersOf(meetings).flatMap((cluster) => {
    const wished = Math.max(...cluster.map(({ lane }) => lane)) + 1;
    const lanes = Math.min(wished, fitting);
    const blocks: Block<M>[] = [];
    // The last lane takes all that have none: what overlaps there becomes one block.
    let last: Block<M> | undefined;
    for (const { meeting, lane: wish } of cluster) {
      const lane = Math.min(wish, lanes - 1);
      const isLast = lane === lanes - 1;
      const { start, end } = meeting;
      if (isLast && last && start < endOf(last)) {
        last.meetings.push(meeting);
        last.end = Math.max(endOf(last), endOf(meeting));
        continue;
      }
      const block = { meetings: [meeting], lane, lanes, start, end };
      blocks.push(block);
      if (isLast) last = block;
    }
    return blocks;
  });
}
