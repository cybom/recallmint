import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { sample, initial } from "../src/sample.ts";
import { validateDeck, validateLibrary, layers, newDeck, parse } from "../src/types.ts";
import {
  withSource,
  localDrafts,
  worksheet,
  portable,
  tsv,
  readPairs,
  importDeck,
  evidence,
  citewake,
} from "../src/sources.ts";
import {
  DAY,
  status,
  sessionCards,
  nextDue,
  analyze,
  forecast,
  dayStats,
  calibration,
} from "../src/schedule.ts";
import { buildMessages, acceptAnswer } from "../src/model.ts";

const time = Date.UTC(2026, 6, 12, 10);
const base = sample(false, time);
const event = (at, grade = "correct", confidence = 3) => ({
  at: time + at,
  grade,
  confidence,
  mode: "review",
  duration: 24000,
  card: "c0",
  answer: "",
});
const hour = 3600000;

test("both fictional decks have grounded answers and a useful first session", () => {
  const lib = validateLibrary(initial(true, time));
  for (const d of lib.decks) {
    const s = analyze(d, time);
    assert.equal(s.states.filter((x) => x.stale).length, 0);
    assert.equal(s.plan.length, 5);
    assert.equal(s.delayed, 2);
    assert.ok(s.plan[0].blind && s.plan[1].blind);
    assert.equal(s.states.filter((m) => m.mastered).length, 5);
  }
});
test("identifiers and normalized front text must be unique", () => {
  assert.throws(() =>
    validateDeck({
      ...base,
      cards: [
        ...base.cards,
        { ...base.cards[0], id: "extra", front: "  " + base.cards[0].front.toUpperCase() },
      ],
    }),
  );
  assert.throws(() => validateDeck({ ...base, chapters: [...base.chapters, base.chapters[1]] }));
  assert.throws(() => validateDeck({ ...base, history: [{ ...event(0), card: "unknown" }] }));
  assert.throws(() => validateLibrary({ ...initial(false), active: "other" }));
});
test("bounds oversized and malformed imports", () => {
  for (const patch of [
    { format: "v0" },
    { title: " " },
    { cards: new Array(1501) },
    { sources: [{ id: "x", title: "x", text: "s".repeat(300001) }] },
    { history: [event(0, "pass")] },
    { history: [event(0, "miss", 4)] },
  ]) {
    assert.throws(() => validateDeck({ ...base, ...patch }));
  }
  assert.throws(() => parse("[]!"));
  assert.deepEqual(parse("\uFEFF {}"), {});
});
test("topic dependencies are ordered and must be acyclic", () => {
  assert.equal(layers([...base.chapters].reverse())[0][0].id, "t0");
  assert.throws(
    () =>
      layers([
        { id: "a", requires: ["b"] },
        { id: "b", requires: ["a"] },
      ]),
    /cyclic/,
  );
  assert.throws(() => layers([{ id: "a", requires: ["unknown"] }]), /cyclic/);
});
test("prerequisite gates affect new cards only", () => {
  const d = { ...base, history: [] };
  assert.equal(analyze(d, time).plan.length, 2);
  const seen = [event(-DAY)];
  assert.equal(analyze({ ...d, history: seen }, time).plan.length, 4);
  assert.equal(
    analyze({ ...d, history: [{ ...event(-DAY, "miss"), card: "c10" }] }, time).plan.length,
    3,
  );
});
test("high-confidence misses return in five minutes and persist until two spaced successes", () => {
  const miss = event(0, "miss");
  const mem = (log) => status(base.cards[0], log, false, time + 8 * DAY);
  assert.equal(mem([miss]).due, time + 300000);
  assert.equal(mem([event(0, "miss", 2)]).due, time + 720000);
  assert.ok(mem([miss, event(hour)]).blind);
  assert.equal(mem([miss, event(hour), event(2 * hour)]).streak, 1);
  assert.equal(mem([miss, event(hour), event(13 * hour)]).blind, false);
});
test("rapid retries cannot accumulate extra days", () => {
  const r = status(
    base.cards[0],
    Array.from({ length: 50 }, (_, i) => event(i * 60000)),
    false,
    time,
  );
  assert.equal(r.streak, 1);
  assert.equal(r.days, 1);
  assert.equal(r.due, time + DAY);
  assert.equal(nextDue(event(0, "partial"), 40, 8).due, time + 3 * hour);
  assert.equal(nextDue(event(0), 119, 6).days, 120);
});
test("exam rotates across chapters and sprint puts blind spots first", () => {
  const s = analyze(base, time);
  const ids = sessionCards(s.states, 6, "exam", () => 0.42);
  assert.equal(new Set(ids.map((id) => base.cards.find((c) => c.id === id).topic)).size, 6);
  assert.deepEqual(sessionCards(s.states, 2, "sprint", () => 0.42).sort(), ["c6", "c8"]);
});
test("calendar and calibration report observations without inventing data", () => {
  assert.equal(calibration([])[0].ratio, null);
  assert.equal(calibration([event(0), event(0, "miss"), event(0, "partial")])[2].ratio, 1 / 3);
  assert.equal(
    dayStats(base, time).reduce((a, v) => a + v.n, 0),
    base.history.length,
  );
  assert.equal(
    forecast(analyze(base, time).states, time).reduce((a, b) => a + b, 0),
    10,
  );
});
test("stale quotations are quarantined until repaired", () => {
  const d = { ...base, sources: [{ ...base.sources[0], text: "New text." }] };
  const s = analyze(d, time);
  assert.equal(s.plan.length, 0);
  assert.deepEqual(sessionCards(s.states, 5, "exam"), []);
  assert.ok(!evidence(d, d.cards[0]).found);
  assert.equal(analyze(base, time).states[0].stale, false);
});
test("local drafts include definitions, marked terms, Q&A and numeric cloze", () => {
  const raw = readFileSync("examples/notes.md", "utf8");
  const rows = localDrafts(raw, false);
  assert.equal(rows.length, 4);
  assert.equal(rows[2].back, "three hours");
  assert.equal(rows[3].back, "15");
  assert.ok(rows.every((r) => raw.includes(r.quote)));
  const deck = newDeck("Notes", "Topic");
  assert.equal(withSource(deck, "lab", raw, deck.chapters[0].id, rows).cards.length, 4);
  assert.throws(() => withSource(deck, "lab", "xx", deck.chapters[0].id, rows));
});
test("Chinese definitions and full-width duplicate handling", () => {
  const a = localDrafts("# 提示\n词元：切分单位\n词元：其他定义\n训练样本是指模型学习的素材", true);
  assert.equal(a.length, 2);
  assert.equal(a[0].hint, "提示");
  assert.equal(a[1].back, "模型学习的素材");
});
test("PDF-style page breaks and repeated passages", () => {
  const doc = { ...base.sources[0], text: "p1\n\f\np2\nok\nok" };
  const e = evidence({ ...base, sources: [doc] }, { ...base.cards[0], quote: "ok" });
  assert.equal(e.page, 2);
  assert.equal(e.line, 4);
  assert.equal(e.multiple, true);
});
test("Citewake imports only current source texts", () => {
  const raw = {
    format: "citewake/v1",
    sources: [{ title: "A", text: "now", previous: "secret" }],
    claims: [{ claim: "unknown" }],
  };
  assert.deepEqual(citewake(JSON.stringify(raw)), [{ title: "A", text: "now" }]);
  assert.throws(() => citewake("{}"));
});
test("portable decks strip attempts and import with a fresh id", () => {
  const copy = importDeck(JSON.stringify(portable(base)));
  assert.equal(copy.history.length, 0);
  assert.notEqual(copy.id, base.id);
  assert.equal(copy.sources.length, 1);
});
test("Anki-compatible text roundtrip, hash prefix and Markdown escaping", () => {
  const d = { ...base, cards: [{ ...base.cards[0], front: '# <html> "example"', back: '"answer"' }] };
  const [r] = readPairs(tsv(d));
  assert.equal(r.front, d.cards[0].front);
  assert.equal(r.back, d.cards[0].back);
  assert.doesNotMatch(worksheet(d, false), /<html>/);
  assert.throws(() => readPairs("A"));
});
test("generation accepts only distinct questions with literal support", () => {
  const task = { kind: "generate", body: "We open at 9 am." };
  const card = { front: "When do you open?", back: "9 am", quote: "at 9 am." };
  const r = acceptAnswer(
    task,
    JSON.stringify({
      cards: [
        null,
        card,
        card,
        { ...card, front: "We open at nine." },
        { ...card, front: "What time?", quote: "At 4." },
      ],
    }),
  );
  assert.equal(r.items.length, 1);
  assert.equal(r.rejected, 4);
  assert.throws(() => buildMessages({ ...task, body: "x".repeat(14501) }));
});
test("tutor cannot assign grades, invent a quote or echo the whole question as a follow-up", () => {
  const task = {
    kind: "tutor",
    question: "How many?",
    reference: "Two",
    reply: "One",
    quote: "Borrow two books.",
  };
  const reply = {
    quote: "two books",
    insight: "Your guess was too low.",
    grade: "correct",
    followup: task.question,
  };
  const result = acceptAnswer(task, JSON.stringify(reply));
  assert.equal(result.grade, undefined);
  assert.equal(result.followup, "");
  assert.throws(() => acceptAnswer(task, JSON.stringify({ ...reply, quote: "three" })));
  assert.throws(() => acceptAnswer(task, JSON.stringify({ ...reply, insight: "feedback" })));
});
test("CLI checks a portable deck with no installation", () => {
  const run = spawnSync(process.execPath, ["bin/recallmint.ts", "check", "examples/field.json"], {
    encoding: "utf8",
  });
  assert.equal(run.status, 0);
  assert.equal(JSON.parse(run.stdout).cards, 4);
});
