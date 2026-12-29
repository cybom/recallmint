import { expect, fold, parse, uid, validateDeck, obj, text } from "./types.ts";
import type { Card, Deck, Suggested } from "./types.ts";

/** Turn definitions and explicit Q/A lines into inspectable source-linked candidates. */
export function localDrafts(raw: string, zh: boolean): Suggested[] {
  const out: Suggested[] = [];
  const seen = new Set<string>();
  let heading = "";
  for (const full of raw.split(/\r?\n/)) {
    const line = full.trim().replace(/^(?:[-*+]\s+|\d+[.)]\s*)/, "");
    if (!line || line.length > 1500) continue;
    if (/^#+\s+/.test(line)) {
      heading = line.replace(/^#+\s+/, "").slice(0, 80);
      continue;
    }
    const pair = line.match(
      /^(.{1,160}?)\s*(?:::|\t|：|:\s+|\s[—–]\s|\sis\s|\smeans\s|指的是|是指)\s*(.{2,})$/iu,
    );
    let front = "",
      back = "";
    if (pair) {
      const term = pair[1].trim().replace(/^\*\*|\*\*$/g, "");
      back = pair[2].trim();
      front =
        /[?？]$/.test(term) || line.includes("::") || line.includes("\t")
          ? term
          : zh
            ? "请解释「" + term + "」。"
            : "Explain “" + term + "”.";
    } else {
      const mark = line.match(/\*\*([^*]{2,75})\*\*|==([^=]{2,75})==/);
      if (mark) {
        back = mark[1] ?? mark[2];
        front = line.replace(mark[0], "_____");
      } else {
        const key = line.match(/\b\d{1,5}(?:\.\d+)?(?:%|ms|GB|KB|s)?|[一-龥]{1,5}年\d{1,2}月/u)?.[0];
        if (!key || line.length < 12 || line.indexOf(key) !== line.lastIndexOf(key)) continue;
        front = line.replace(key, "_____");
        back = key;
      }
    }
    if (!front || !back || front.length > 1000 || seen.has(fold(front))) continue;
    seen.add(fold(front));
    out.push({ front, back, quote: line, hint: heading });
    if (out.length >= 150) break;
  }
  return out;
}
export function withSource(deck: Deck, title: string, body: string, topic: string, rows: Suggested[]) {
  expect(rows.length > 0, "Pick some cards · 至少选择一张卡片");
  const source = { title, id: uid(), text: body.trim() };
  const added = rows.map((c) => {
    expect(
      c.quote && source.text.includes(c.quote.trim()),
      "Evidence no longer matches · 引文与当前资料不符",
    );
    return { ...c, id: uid(), topic, source: source.id };
  });
  return validateDeck({ ...deck, sources: [...deck.sources, source], cards: [...deck.cards, ...added] });
}
export function evidence(d: Deck, c: Card) {
  const source = d.sources.find((s) => s.id === c.source);
  if (!source) return null;
  const offset = source.text.indexOf(c.quote);
  if (offset === -1)
    return { source, found: false, line: 0, page: 0, multiple: false, lead: "", trail: "" };
  const start = source.text.slice(0, offset);
  return {
    source,
    found: true,
    line: start.split(/\r\n|\n|\r/).length,
    page: start.split("\f").length,
    multiple: source.text.indexOf(c.quote, offset + 1) >= 0,
    lead: start.slice(-120),
    trail: source.text.slice(offset + c.quote.length, offset + c.quote.length + 160),
  };
}
export function portable(d: Deck) {
  return { ...d, history: [], sample: false };
}
const flatten = (s: string) => s.replace(/[\t\r\n]+/g, " ").trim();
export function tsv(d: Deck) {
  return (
    [
      "#separator:tab",
      "#html:false",
      "#tags column:3",
      ...d.cards.map((c) => {
        const topic = d.chapters.find((t) => t.id === c.topic)!;
        const front = flatten(c.front);
        return [
          (front.startsWith("#") ? " " : "") + front,
          flatten(c.back),
          flatten(topic.name).replace(/\s+/g, "_"),
        ]
          .map((field) => (field.includes('"') ? '"' + field.replaceAll('"', '""') + '"' : field))
          .join("\t");
      }),
    ].join("\n") + "\n"
  );
}
export function readPairs(raw: string) {
  const rows: Suggested[] = [];
  const tab = raw.replace(/^\uFEFF/, "").split(/\r?\n/);
  const decode = (item: string) =>
    item.startsWith('"') && item.endsWith('"')
      ? item.slice(1, -1).replaceAll('""', '"').trim()
      : item.trim();
  for (const line of tab) {
    if (!line.trim() || line.startsWith("#")) continue;
    const [front, back] = line.split("\t").map(decode);
    expect(front && back, "Use two tab-separated columns · 请用制表符分隔问题和答案");
    rows.push({ front, back, quote: "", hint: "" });
  }
  expect(rows.length > 0 && rows.length <= 1500, "Expected 1–1,500 cards · 支持 1 至 1500 张卡片");
  return rows;
}
/** Read only the current source texts. Never promote unchecked claims to answers. */
export function citewake(raw: string) {
  const value = obj(parse(raw));
  expect(
    value.format === "citewake/v1" &&
      Array.isArray(value.sources) &&
      value.sources.length &&
      value.sources.length <= 24,
    "Expected a Citewake notebook · 需要 Citewake 笔记本",
  );
  return value.sources.map((item) => {
    const source = obj(item);
    return { title: text(source.title, 180).slice(0, 150), text: text(source.text, 300000) };
  });
}
export function importDeck(data: string) {
  return validateDeck({ ...validateDeck(parse(data)), id: uid(), sample: false });
}
function md(text: string) {
  return flatten(text).replace(/([\\`*_\[\]<>#|])/g, "\\$1");
}
export function worksheet(d: Deck, zh: boolean, ids?: string[]) {
  const cards = ids ? ids.flatMap((id) => d.cards.filter((c) => c.id === id)) : d.cards;
  const out = ["# " + md(d.title), "", zh ? "## 练习题" : "## Practice", ""];
  cards.forEach((c, i) =>
    out.push(i + 1 + ". " + md(c.front), "", "   ______________________________________", ""),
  );
  out.push(zh ? "## 参考答案" : "## Answer key", "");
  cards.forEach((c, i) => {
    const match = evidence(d, c);
    out.push(i + 1 + ". " + md(c.back));
    if (match)
      out.push(
        "   - " +
          md(match.source.title) +
          (match.found ? " · L" + match.line : " · " + (zh ? "原文已变更" : "source changed")),
      );
    out.push("");
  });
  return out.join("\n");
}
