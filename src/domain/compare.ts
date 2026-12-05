import type { Segment, Snapshot } from '../core/types'

export type Verdict = 'a-less' | 'b-less' | 'pending' | 'a-only' | 'b-only'
export type ComparedSegment = { start: number; end: number; a?: Segment; b?: Segment; verdict: Verdict }
export type Comparison = {
  rows: ComparedSegment[]
  comparable: number
  aLess: number
  bLess: number
  pending: number
  oneSided: number
}

const keyOf = (segment: Segment) => segment.start + '–' + segment.end

// 只认原演算快照里已累计的区段；同一对相邻时点重复出现时只计一次（重试补算不重复计量）。
function ownSegments(run: Snapshot | undefined): Segment[] {
  const seen = new Set<string>()
  const segments: Segment[] = []
  for (const segment of run?.result.segments ?? []) {
    const key = keyOf(segment)
    if (seen.has(key)) continue
    seen.add(key)
    segments.push(segment)
  }
  return segments
}

// 对照两份已签演算：两次演算都累计过的同一对相邻时点才可比；
// 只有一方有的区段留空；误差范围分不开写待定；不按总量判定。
export function compareRuns(a: Snapshot | undefined, b: Snapshot | undefined): Comparison {
  const rows = new Map<string, ComparedSegment>()
  for (const segment of ownSegments(a)) {
    rows.set(keyOf(segment), { start: segment.start, end: segment.end, a: segment, verdict: 'a-only' })
  }
  for (const segment of ownSegments(b)) {
    const key = keyOf(segment)
    const row = rows.get(key)
    if (!row) {
      rows.set(key, { start: segment.start, end: segment.end, b: segment, verdict: 'b-only' })
    } else {
      row.b = segment
      row.verdict = row.a!.high < segment.low ? 'a-less' : segment.high < row.a!.low ? 'b-less' : 'pending'
    }
  }
  const ordered = [...rows.values()].sort((left, right) => {
    const shared = (row: ComparedSegment) => (row.a && row.b ? 0 : 1)
    return shared(left) - shared(right) || left.start - right.start || left.end - right.end
  })
  return {
    rows: ordered,
    comparable: ordered.filter(row => row.a && row.b).length,
    aLess: ordered.filter(row => row.verdict === 'a-less').length,
    bLess: ordered.filter(row => row.verdict === 'b-less').length,
    pending: ordered.filter(row => row.verdict === 'pending').length,
    oneSided: ordered.filter(row => !row.a || !row.b).length,
  }
}
