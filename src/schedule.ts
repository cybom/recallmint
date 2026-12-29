import { layers } from "./types.ts";
import type { Attempt, Card, Chapter, Deck, Grade } from "./types.ts";

export const DAY = 86400000;
const MIN = 60000;
export function dayStart(now: number, offset = 0) {
  const t = new Date(now);
  t.setHours(0, 0, 0, 0);
  t.setDate(t.getDate() + offset);
  return t.getTime();
}
export interface Memory {
  card: Card;
  last: Attempt | undefined;
  streak: number;
  attempts: number;
  days: number;
  due: number;
  ready: boolean;
  blind: boolean;
  stale: boolean;
  mastered: boolean;
}
export function nextDue(row: Attempt, previousDays: number, streak: number) {
  if (row.grade === "miss") return { days: 0, due: row.at + (row.confidence === 3 ? 5 : 12) * MIN };
  if (row.grade === "partial") return { days: 0, due: row.at + 3 * 60 * MIN };
  const factor = [0, 1.35, 2, 2.35][row.confidence];
  const days =
    streak === 0
      ? 1
      : Math.min(120, Math.max(previousDays + 1, Math.round(Math.max(1, previousDays) * factor)));
  return { days, due: row.at + days * DAY };
}
export function status(card: Card, log: Attempt[], stale: boolean, now: number): Memory {
  let streak = 0,
    due = 0,
    days = 0,
    lastCredited = -Infinity;
  let blind = false;
  for (const row of log) {
    if (row.grade === "miss" && row.confidence === 3) blind = true;
    // Rapidly flipping the same correct card cannot manufacture a long interval.
    if (row.grade === "correct" && row.at - lastCredited < 12 * 60 * MIN) continue;
    const schedule = nextDue(row, days, streak);
    days = schedule.days;
    due = schedule.due;
    if (row.grade === "correct") {
      streak++;
      lastCredited = row.at;
      if (streak >= 2) blind = false;
    } else {
      streak = 0;
      lastCredited = -Infinity;
    }
  }
  return {
    card,
    last: log.at(-1),
    attempts: log.length,
    streak,
    due,
    days,
    blind,
    ready: !stale && due <= now,
    stale,
    mastered: !stale && streak >= 2,
  };
}
export interface TopicStats {
  topic: Chapter;
  total: number;
  learned: number;
  due: number;
  blind: number;
  ratio: number;
  missing: string[];
  available: boolean;
}
export interface Study {
  states: Memory[];
  topics: TopicStats[];
  today: number;
  plan: Memory[];
  delayed: number;
}
export function analyze(d: Deck, now: number): Study {
  const log = new Map(d.cards.map((c) => [c.id, [] as Attempt[]]));
  for (const r of d.history) log.get(r.card)?.push(r);
  const docs = new Map(d.sources.map((s) => [s.id, s.text]));
  const states = d.cards.map((c) =>
    status(c, log.get(c.id)!, !!c.source && !docs.get(c.source)?.includes(c.quote), now),
  );
  const topics: TopicStats[] = [];
  for (const topic of layers(d.chapters).flat()) {
    const part = states.filter((s) => s.card.topic === topic.id);
    const learned = part.filter((s) => s.mastered).length;
    const missing = topic.requires.filter((id) => {
      const t = topics.find((x) => x.topic.id === id)!;
      const ready = states.some((m) => m.card.topic === id && !m.stale && m.streak > 0);
      return !ready || !t.available;
    });
    topics.push({
      topic,
      total: part.length,
      learned,
      ratio: part.length ? learned / part.length : 0,
      due: part.filter((s) => s.ready).length,
      blind: part.filter((s) => s.blind).length,
      missing,
      available: !missing.length,
    });
  }
  const unlocked = new Set(topics.filter((t) => t.available).map((t) => t.topic.id));
  const ready = states.filter((s) => s.ready);
  const priority = (m: Memory) =>
    m.blind ? 0 : m.last?.grade === "miss" ? 1 : m.last?.grade === "partial" ? 2 : m.last ? 3 : 4;
  const plan = ready
    .filter((m) => unlocked.has(m.card.topic) || m.attempts > 0)
    .sort((a, b) => priority(a) - priority(b) || a.due - b.due);
  const since = dayStart(now);
  return {
    states,
    topics,
    plan,
    delayed: ready.length - plan.length,
    today: new Set(d.history.filter((r) => r.at >= since && r.at <= now).map((r) => r.card)).size,
  };
}
export function calibration(rows: Attempt[]) {
  return ([1, 2, 3] as const).map((confidence) => {
    const group = rows.filter((r) => r.confidence === confidence);
    const correct = group.filter((r) => r.grade === "correct").length;
    return {
      confidence,
      n: group.length,
      correct,
      ratio: group.length ? correct / group.length : null,
      miss: group.filter((r) => r.grade === "miss").length,
    };
  });
}
export function forecast(states: Memory[], now: number, days = 7) {
  return Array.from({ length: days }, (_, offset) => {
    const from = offset ? dayStart(now, offset) : 0,
      to = dayStart(now, offset + 1);
    return states.filter((m) => !m.stale && m.last && m.due >= from && m.due < to).length;
  });
}
export function sessionCards(states: Memory[], max: number, mode: "sprint" | "exam", rng = Math.random) {
  const list = states.filter((s) => !s.stale);
  // Randomized ties keep practice varied. Exam sampling rotates across topics.
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  if (mode === "sprint") {
    const score = (s: Memory) =>
      s.blind ? 10 : s.last && s.last.grade !== "correct" ? 7 : !s.streak ? 4 : s.ready ? 3 : 0;
    list.sort((a, b) => score(b) - score(a));
    return list.slice(0, max).map((m) => m.card.id);
  }
  const groups = new Map<string, Memory[]>();
  for (const item of list) {
    const q = groups.get(item.card.topic) ?? [];
    q.push(item);
    groups.set(item.card.topic, q);
  }
  const out: string[] = [];
  while (out.length < Math.min(max, list.length)) {
    for (const q of groups.values()) {
      const next = q.pop();
      if (next) out.push(next.card.id);
      if (out.length === max) break;
    }
  }
  return out;
}
export function dayStats(d: Deck, now: number) {
  return Array.from({ length: 28 }, (_, i) => {
    const at = dayStart(now, i - 27),
      end = dayStart(now, i - 26);
    const rows = d.history.filter((r) => r.at >= at && r.at < end && r.at <= now);
    return { at, n: rows.length, correct: rows.filter((r) => r.grade === "correct").length };
  });
}
export const score = (g: Grade) => (g === "correct" ? 1 : g === "partial" ? 0.5 : 0);
