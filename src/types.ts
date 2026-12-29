export type Confidence = 1 | 2 | 3;
export type Grade = "miss" | "partial" | "correct";
export type Mode = "review" | "sprint" | "exam";
export interface Chapter {
  id: string;
  name: string;
  requires: string[];
}
export interface Source {
  id: string;
  title: string;
  text: string;
}
export interface Card {
  id: string;
  topic: string;
  front: string;
  back: string;
  hint: string;
  source: string;
  quote: string;
}
export interface Attempt {
  card: string;
  at: number;
  grade: Grade;
  confidence: Confidence;
  mode: Mode;
  duration: number;
  /** Store the learner's answer only when nonempty. Omitted from portable decks. */
  answer: string;
}
export interface Deck {
  format: "recallmint/v1";
  id: string;
  title: string;
  subtitle: string;
  chapters: Chapter[];
  sources: Source[];
  cards: Card[];
  history: Attempt[];
  sample: boolean;
}
export interface Library {
  format: "recallmint/library-v1";
  revision: number;
  decks: Deck[];
  active: string;
  goal: number;
}
export interface Suggested {
  front: string;
  back: string;
  quote: string;
  hint: string;
}
export class StudyError extends Error {}
export const uid = () => crypto.randomUUID();
export const fold = (s: string) => s.normalize("NFKC").toLowerCase().trim().replace(/\s+/gu, " ");
export function expect(cond: unknown, message: string): asserts cond {
  if (!cond) throw new StudyError(message);
}
export function obj(v: unknown): Record<string, unknown> {
  expect(v && typeof v === "object" && !Array.isArray(v), "Expected a JSON object · 需要 JSON 对象");
  return v as Record<string, unknown>;
}
export function text(s: unknown, max: number, optional = false) {
  expect(
    typeof s === "string" && s.length <= max && (optional || s.trim()) && !s.includes("\0"),
    "Missing or oversized text (max " + max + ") · 文字为空或过长",
  );
  return s.trim();
}
function list(v: unknown, max: number) {
  expect(Array.isArray(v) && v.length <= max, "Invalid list (max " + max + ") · 列表超过上限");
  return v as unknown[];
}
function id(value: unknown) {
  const key = text(value, 80);
  expect(/^[a-zA-Z0-9._-]+$/.test(key), "Invalid ID · 编号无效");
  return key;
}
function unique(a: string[]) {
  expect(new Set(a).size === a.length, "Duplicate names or IDs · 名称或编号重复");
}
function integer(v: unknown, min: number, max: number): number {
  expect(
    Number.isSafeInteger(v) && Number(v) >= min && Number(v) <= max,
    "Number outside allowed range · 数字超出范围",
  );
  return Number(v);
}
function oneOf<T extends string>(v: unknown, allowed: T[]): T {
  expect(typeof v === "string" && allowed.includes(v as T), "Invalid value · 值无效");
  return v as T;
}
export function layers(topics: Chapter[]): Chapter[][] {
  const pending = new Set(topics.map((t) => t.id));
  const done = new Set<string>();
  const levels: Chapter[][] = [];
  while (pending.size) {
    const next = topics.filter((t) => pending.has(t.id) && t.requires.every((x) => done.has(x)));
    expect(next.length, "Unknown or cyclic prerequisite · 前置章节不存在或存在循环依赖");
    for (const t of next) {
      pending.delete(t.id);
      done.add(t.id);
    }
    levels.push(next);
  }
  return levels;
}
export function validateDeck(raw: unknown): Deck {
  const d = obj(raw);
  expect(d.format === "recallmint/v1", "Unsupported deck format · 卡组格式不兼容");
  const chapters = list(d.chapters, 48).map((v) => {
    const c = obj(v);
    return { id: id(c.id), name: text(c.name, 80), requires: list(c.requires ?? [], 12).map(id) };
  });
  expect(chapters.length, "Add at least one topic · 至少添加一个章节");
  unique(chapters.map((t) => t.id));
  unique(chapters.map((t) => fold(t.name)));
  layers(chapters);
  const sources = list(d.sources ?? [], 48).map((v) => {
    const s = obj(v);
    return { id: id(s.id), title: text(s.title, 150), text: text(s.text, 300000) };
  });
  unique(sources.map((s) => s.id));
  expect(
    sources.reduce((n, s) => n + s.text.length, 0) <= 1200000,
    "Sources exceed 1.2 M characters · 资料总量超过 120 万字符",
  );
  const cards = list(d.cards, 1500).map((v) => {
    const c = obj(v);
    const topic = id(c.topic);
    expect(
      chapters.some((t) => t.id === topic),
      "Missing topic · 找不到章节",
    );
    const source = c.source ? id(c.source) : "",
      quote = text(c.quote ?? "", 1500, true);
    if (source)
      expect(quote && sources.some((s) => s.id === source), "Missing evidence · 引文或资料缺失");
    else expect(!quote, "Quote needs a source · 引文缺少资料");
    return {
      id: id(c.id),
      topic,
      front: text(c.front, 1000),
      back: text(c.back, 3000),
      hint: text(c.hint ?? "", 700, true),
      source,
      quote,
    };
  });
  unique(cards.map((c) => c.id));
  unique(cards.map((c) => fold(c.front)));
  const ids = new Set(cards.map((c) => c.id));
  const history: Attempt[] = list(d.history ?? [], 60000)
    .map((v) => {
      const r = obj(v),
        card = id(r.card);
      expect(ids.has(card), "History references missing card · 找不到历史记录对应的卡片");
      return {
        card,
        at: integer(r.at, 0, 8640000000000000),
        confidence: integer(r.confidence, 1, 3) as Confidence,
        grade: oneOf<Grade>(r.grade, ["miss", "partial", "correct"]),
        mode: oneOf<Mode>(r.mode, ["review", "sprint", "exam"]),
        duration: integer(r.duration ?? 0, 0, 86400000),
        answer: text(r.answer ?? "", 2000, true),
      };
    })
    .sort((a, b) => a.at - b.at);
  return {
    format: "recallmint/v1",
    id: id(d.id),
    title: text(d.title, 100),
    subtitle: text(d.subtitle ?? "", 230, true),
    chapters,
    sources,
    cards,
    history,
    sample: d.sample === true,
  };
}
export function validateLibrary(raw: unknown): Library {
  const o = obj(raw);
  expect(o.format === "recallmint/library-v1", "Invalid library format · 备份格式无效");
  const decks = list(o.decks, 20).map(validateDeck);
  unique(decks.map((d) => d.id));
  const active = id(o.active);
  expect(
    decks.some((d) => d.id === active),
    "Active deck missing · 当前卡组缺失",
  );
  return {
    format: "recallmint/library-v1",
    revision: integer(o.revision ?? 0, 0, 1e9),
    goal: integer(o.goal, 1, 100),
    active,
    decks,
  };
}
export function newDeck(title: string, topic: string): Deck {
  return validateDeck({
    format: "recallmint/v1",
    id: uid(),
    title,
    chapters: [{ id: uid(), name: topic, requires: [] }],
    cards: [],
  });
}
export function parse(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, "").trim());
  } catch {
    throw new StudyError("Invalid JSON · 请检查 JSON 格式");
  }
}
