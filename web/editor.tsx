import { useState } from "preact/hooks";
import {
  ArrowRight,
  Check,
  FileInput,
  FilePenLine,
  NotebookPen,
  Plus,
  Trash2,
  Upload,
} from "lucide-preact";
import { fold, uid } from "../src/types.ts";
import type { Card, Chapter, Suggested } from "../src/types.ts";
import { citewake, localDrafts, readPairs, withSource } from "../src/sources.ts";
import { date, ModelPanel, SourceQuote, statusLabel, useApp } from "./shared.tsx";
import { read, message } from "./client.ts";

function TopicPicker({
  value,
  select,
  all = false,
}: {
  value: string;
  select: (v: string) => void;
  all?: boolean;
}) {
  const { d, t } = useApp();
  return (
    <label>
      {t("Topic", "章节")}
      <select value={value} onChange={(e) => select(e.currentTarget.value)}>
        {all && <option value="">{t("All topics", "全部章节")}</option>}
        {d.chapters.map((k) => (
          <option key={k.id} value={k.id}>
            {k.name}
          </option>
        ))}
      </select>
    </label>
  );
}
function TopicEditor() {
  const { d, t, saveDeck, busy } = useApp();
  const blank: Chapter = { id: "", name: "", requires: [] };
  const [c, put] = useState(blank);
  return (
    <details class="box">
      <summary>{t("Topics & prerequisites", "章节与前置关系")}</summary>
      <div class="stack">
        <div class="line">
          {d.chapters.map((v) => (
            <button key={v.id} aria-pressed={v.id === c.id} onClick={() => put(v)}>
              {v.name}
            </button>
          ))}
          <button onClick={() => put(blank)}>
            <Plus size={15} />
            {t("New topic", "新建章节")}
          </button>
        </div>
        <label>
          {t("Topic name", "章节名")}
          <input
            value={c.name}
            maxLength={80}
            onInput={(e) => put({ ...c, name: e.currentTarget.value })}
          />
        </label>
        <fieldset>
          <legend>{t("Prerequisites", "前置章节")}</legend>
          <div class="line">
            {d.chapters
              .filter((x) => x.id !== c.id)
              .map((x) => (
                <label key={x.id} class="inline">
                  <input
                    type="checkbox"
                    checked={c.requires.includes(x.id)}
                    onChange={(e) =>
                      put({
                        ...c,
                        requires: e.currentTarget.checked
                          ? [...c.requires, x.id]
                          : c.requires.filter((s) => s !== x.id),
                      })
                    }
                  />
                  {x.name}
                </label>
              ))}
          </div>
        </fieldset>
        <div class="line">
          <button
            disabled={busy || !c.name.trim()}
            class="primary"
            onClick={async () => {
              const chapters = c.id
                ? d.chapters.map((r) => (r.id === c.id ? c : r))
                : [...d.chapters, { ...c, id: uid() }];
              if (await saveDeck({ ...d, chapters })) put(blank);
            }}
          >
            {t("Save topic", "保存章节")}
          </button>
          {c.id && (
            <button
              disabled={
                busy ||
                d.chapters.length === 1 ||
                d.cards.some((v) => v.topic === c.id) ||
                d.chapters.some((v) => v.requires.includes(c.id))
              }
              onClick={async () => {
                if (await saveDeck({ ...d, chapters: d.chapters.filter((v) => v.id !== c.id) }))
                  put(blank);
              }}
            >
              {t("Remove unused topic", "移除空闲章节")}
            </button>
          )}
        </div>
      </div>
    </details>
  );
}
function SourceEditor() {
  const { d, t, saveDeck, busy } = useApp();
  const [id, select] = useState(d.sources[0]?.id);
  const source = d.sources.find((s) => s.id === id);
  const [body, setBody] = useState(source?.text ?? "");
  if (!source) return null;
  const linked = d.cards.filter((c) => c.source === id);
  const changed = linked.filter((c) => !body.includes(c.quote));
  return (
    <details class="box">
      <summary>
        {t("Revise sources", "修订原文")} · {d.sources.length}
      </summary>
      <div class="stack">
        <label>
          {t("Source", "资料")}
          <select
            value={id}
            onChange={(e) => {
              const s = d.sources.find((s) => s.id === e.currentTarget.value)!;
              select(s.id);
              setBody(s.text);
            }}
          >
            {d.sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Updated text", "修订后的资料")}
          <textarea rows={8} value={body} onInput={(e) => setBody(e.currentTarget.value)} />
        </label>
        <small>
          {linked.length} {t("linked cards", "张关联卡片")} · {changed.length}{" "}
          {t("will be paused", "张需重新核对")}
        </small>
        {changed.slice(0, 15).map((c) => (
          <div class="warning" key={c.id}>
            {c.front}
          </div>
        ))}
        <div class="line">
          <button
            disabled={busy || !body.trim() || body === source.text}
            onClick={() =>
              saveDeck({ ...d, sources: d.sources.map((s) => (s.id === id ? { ...s, text: body } : s)) })
            }
          >
            {t("Save revision", "保存修订")}
          </button>
          {!linked.length && (
            <button
              onClick={async () => {
                if (confirm(t("Delete this unused source?", "移除无关联的资料？"))) {
                  const sources = d.sources.filter((s) => s.id !== id);
                  if (await saveDeck({ ...d, sources })) {
                    select(sources[0]?.id);
                    setBody(sources[0]?.text ?? "");
                  }
                }
              }}
            >
              {t("Delete source", "移除资料")}
            </button>
          )}
        </div>
      </div>
    </details>
  );
}

function CardEditor({ initial, close }: { initial: Card; close: () => void }) {
  const { t, d, busy, saveDeck } = useApp();
  const [c, put] = useState(initial);
  const doc = d.sources.find((s) => s.id === c.source);
  const valid = !doc || (c.quote.trim().length > 0 && doc.text.includes(c.quote.trim()));
  const changed =
    !!initial.id &&
    ["front", "back", "quote", "source"].some((k) => c[k as keyof Card] !== initial[k as keyof Card]);
  const hasHistory = changed && d.history.some((r) => r.card === initial.id);
  return (
    <div class="box practice stack">
      <div class="split">
        <h2>{c.id ? t("Edit card", "编辑卡片") : t("New card", "新建卡片")}</h2>
        <button onClick={close}>{t("Cancel", "取消")}</button>
      </div>
      <TopicPicker value={c.topic} select={(topic) => put({ ...c, topic })} />
      {(["front", "back", "hint"] as const).map((k, i) => (
        <label key={k}>
          {
            [
              t("Question", "问题"),
              t("Reference answer", "参考答案"),
              t("Hint (optional)", "提示（可选）"),
            ][i]
          }
          <textarea
            rows={k === "back" ? 4 : 2}
            value={c[k]}
            onInput={(e) => put({ ...c, [k]: e.currentTarget.value })}
          />
        </label>
      ))}
      <label>
        {t("Source", "资料")}
        <select
          value={c.source}
          onChange={(e) => put({ ...c, source: e.currentTarget.value, quote: "" })}
        >
          <option value="">{t("Personal card", "手写卡片")}</option>
          {d.sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
      {doc && (
        <>
          <label>
            {t("Source text · select a passage to use it", "原文 · 可选择文字作为引文")}
            <textarea
              readOnly
              rows={6}
              value={doc.text}
              onSelect={(e) => {
                const el = e.currentTarget;
                if (el.selectionEnd > el.selectionStart)
                  put({ ...c, quote: el.value.slice(el.selectionStart, el.selectionEnd) });
              }}
            />
          </label>
          <label>
            {t("Exact quote", "原文引句")}
            <textarea
              rows={3}
              value={c.quote}
              onInput={(e) => put({ ...c, quote: e.currentTarget.value })}
            />
          </label>
          {valid ? (
            <SourceQuote c={c} />
          ) : (
            <div class="warning">
              {t(
                "Quote missing. Select or paste a passage from this version.",
                "未找到引文。请从新版资料选择或粘贴原文。",
              )}
            </div>
          )}
        </>
      )}
      {hasHistory && (
        <div class="warning">
          {t(
            "Changing the question, answer or evidence clears this card’s previous attempts. Download a library backup first if needed.",
            "更改题目、答案或引文将清除这张卡的历史。如有需要，请先备份资料库。",
          )}
        </div>
      )}
      <div class="line">
        <button
          class="primary"
          disabled={busy || !valid || !c.front.trim() || !c.back.trim()}
          onClick={async () => {
            const cards = c.id
              ? d.cards.map((old) => (old.id === c.id ? c : old))
              : [...d.cards, { ...c, id: uid() }];
            if (
              await saveDeck({
                ...d,
                cards,
                history: changed ? d.history.filter((h) => h.card !== c.id) : d.history,
              })
            )
              close();
          }}
        >
          <Check size={17} />
          {t("Save card", "保存卡片")}
        </button>
        {c.id && (
          <button
            disabled={busy}
            onClick={async () => {
              if (
                confirm(t("Remove this card and its history?", "删除这张卡和它的历史记录？")) &&
                (await saveDeck({
                  ...d,
                  cards: d.cards.filter((x) => x.id !== c.id),
                  history: d.history.filter((r) => r.card !== c.id),
                }))
              )
                close();
            }}
          >
            <Trash2 size={15} />
            {t("Delete", "删除")}
          </button>
        )}
      </div>
    </div>
  );
}
export function Cards({ open }: { open?: string }) {
  const { d, t, go, practice, study, zh } = useApp();
  const [card, edit] = useState<Card | undefined>(d.cards.find((c) => c.id === open));
  const [q, search] = useState(""),
    [topic, select] = useState(""),
    [state, filter] = useState(""),
    [limit, more] = useState(40);
  const visible = study.states.filter(
    (m) =>
      (!topic || m.card.topic === topic) &&
      fold([m.card.front, m.card.back, m.card.quote].join(" ")).includes(fold(q)) &&
      (!state ||
        (state === "stale"
          ? m.stale
          : state === "blind"
            ? m.blind
            : state === "ready"
              ? m.ready
              : m.mastered)),
  );
  if (card) return <CardEditor initial={card} close={() => edit(undefined)} />;
  return (
    <div class="stack">
      <div class="split">
        <h1>
          {t("Cards", "卡片")} · {visible.length}
        </h1>
        <div class="line">
          <button
            onClick={() =>
              edit({
                id: "",
                topic: topic || d.chapters[0].id,
                source: "",
                quote: "",
                front: "",
                back: "",
                hint: "",
              })
            }
          >
            <Plus size={16} />
            {t("New card", "新建卡片")}
          </button>
          <button class="primary" onClick={() => go("notes")}>
            <NotebookPen size={17} />
            {t("Add notes", "导入笔记")}
          </button>
        </div>
      </div>
      <TopicEditor />
      <SourceEditor />
      <div class="row3">
        <label>
          {t("Search cards", "搜索卡片")}
          <input type="search" value={q} onInput={(e) => search(e.currentTarget.value)} />
        </label>
        <TopicPicker value={topic} select={select} all />
        <label>
          {t("Filter", "筛选")}
          <select value={state} onChange={(e) => filter(e.currentTarget.value)}>
            {["", "ready", "blind", "stale", "mastered"].map((k, i) => (
              <option key={k} value={k}>
                {
                  [
                    t("All cards", "全部"),
                    t("Due", "待复习"),
                    t("Confident miss", "自信答错"),
                    t("Check source", "核对资料"),
                    t("Retained", "巩固"),
                  ][i]
                }
              </option>
            ))}
          </select>
        </label>
      </div>
      {visible.slice(0, limit).map((m) => (
        <details key={m.card.id} class="box card">
          <summary>
            {m.card.front}
            <small>
              {statusLabel(m, t)} · {d.chapters.find((v) => v.id === m.card.topic)?.name} · {m.attempts}{" "}
              {t("attempts", "次作答")}
              {m.last && !m.stale ? " · " + date(m.due, zh, true) : ""}
            </small>
          </summary>
          <div class="stack">
            <b class="pre">{m.card.back}</b>
            <SourceQuote c={m.card} />
            <div class="line">
              <button
                onClick={() => {
                  edit(m.card);
                  window.scrollTo(0, 0);
                }}
              >
                <FilePenLine size={15} />
                {t("Edit card", "编辑卡片")}
              </button>
              <button disabled={m.stale} onClick={() => practice([m.card.id], "sprint")}>
                {t("Practice card", "单题练习")}
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </details>
      ))}
      {!visible.length && (
        <p class="empty">
          {t(
            "No cards match. Add notes or change your filters.",
            "暂无匹配的卡片。可导入笔记或修改筛选条件。",
          )}
        </p>
      )}
      {visible.length > limit && (
        <button onClick={() => more(limit + 40)}>{t("Load more", "加载更多")}</button>
      )}
    </div>
  );
}

type Candidate = Suggested & { use: boolean };
export function Notes() {
  const { d, t, zh, alert, busy, saveDeck, go } = useApp();
  const [title, name] = useState(t("My notes", "我的笔记")),
    [body, put] = useState(""),
    [topic, select] = useState(d.chapters[0].id);
  const [imports, offer] = useState<ReturnType<typeof citewake>>([]);
  const [rows, preview] = useState<Candidate[]>([]),
    [pairs, isPairs] = useState(false),
    [report, explain] = useState("");
  const change = (v: string) => {
    put(v);
    preview([]);
    explain("");
  };
  const show = (items: Suggested[], rejected = 0, pair = false) => {
    const seen = new Set(d.cards.map((c) => fold(c.front)));
    const valid: Candidate[] = [];
    for (const item of items) {
      const key = fold(item.front);
      if (seen.has(key)) continue;
      seen.add(key);
      valid.push({ ...item, use: true });
    }
    preview(valid);
    isPairs(pair);
    explain(
      t(
        `${valid.length} candidates · ${rejected + items.length - valid.length} rejected or repeated.`,
        `${valid.length} 张候选 · ${rejected + items.length - valid.length} 张不合格或重复。`,
      ),
    );
  };
  const selected = rows.filter((r) => r.use);
  const onSave = async () => {
    try {
      const next = pairs
        ? { ...d, cards: [...d.cards, ...selected.map((r) => ({ ...r, topic, id: uid(), source: "" }))] }
        : withSource(d, title, body, topic, selected);
      if (await saveDeck(next)) go("cards");
    } catch (e) {
      alert(message(e));
    }
  };
  return (
    <>
      <h1>{t("Turn notes into questions", "把笔记变成问题")}</h1>
      <p>
        {t(
          "Start with definitions, bold terms, or one question :: answer per line. Check the answers before saving.",
          "每行一个定义、加粗关键词或「问题 :: 答案」。保存前请核实参考答案。",
        )}
      </p>
      <div class="two equal">
        <div class="box stack">
          <label>
            {t("Source title", "资料标题")}
            <input maxLength={150} value={title} onInput={(e) => name(e.currentTarget.value)} />
          </label>
          <TopicPicker value={topic} select={select} />
          <label>
            {t("Note text", "笔记正文")}
            <textarea
              rows={10}
              value={body}
              maxLength={300000}
              placeholder={t("Term: definition\nQuestion? :: Answer", "概念：解释\n问题？ :: 答案")}
              onInput={(e) => change(e.currentTarget.value)}
            />
          </label>
          <div class="line">
            <label class="file">
              <Upload size={16} /> TXT / MD / TSV
              <input
                type="file"
                accept=".txt,.md,.tsv"
                onChange={async (e) => {
                  const el = e.currentTarget,
                    f = el.files?.[0];
                  if (!f) return;
                  try {
                    const s = await read(f, 1200000);
                    name(f.name.slice(0, 150));
                    change(s);
                    if (f.name.toLowerCase().endsWith(".tsv")) show(readPairs(s), 0, true);
                  } catch (e) {
                    alert(message(e));
                  }
                  el.value = "";
                }}
              />
            </label>
            <button
              onClick={() =>
                change(
                  t(
                    "# Field lab\nContext window: the maximum sequence length handled at once.\nOur sample budget equals **768 tokens**.\nWhat does RAG stand for? :: Retrieval-augmented generation.",
                    "# 实验课\n上下文窗口：一次可处理的序列长度上限。\n示例预算为 **768 个词元**。\nRAG 的中文全称？ :: 检索增强生成",
                  ),
                )
              }
            >
              {t("Use sample", "填入示例")}
            </button>
          </div>
          <details>
            <summary>{t("Import from Citewake", "从 Citewake 导入")}</summary>
            <p>
              {t(
                "Choose one current source. Claims and old editions are ignored.",
                "从笔记本中选择一份当前原文，不导入结论和旧版。",
              )}
            </p>
            <label class="file">
              Citewake JSON
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const el = e.currentTarget,
                    f = el.files?.[0];
                  if (!f) return;
                  try {
                    offer(citewake(await read(f)));
                  } catch (e) {
                    alert(message(e));
                  }
                  el.value = "";
                }}
              />
            </label>
            {imports.map((s, i) => (
              <button
                key={i}
                onClick={() => {
                  name(s.title);
                  change(s.text);
                }}
              >
                {s.title}
              </button>
            ))}
          </details>
          <div class="line">
            <button disabled={!body.trim()} class="primary" onClick={() => show(localDrafts(body, zh))}>
              <FileInput size={17} />
              {t("Draft locally", "本地制卡")}
            </button>
            <button
              disabled={!body.trim()}
              onClick={() => {
                try {
                  show(readPairs(body), 0, true);
                } catch (e) {
                  alert(message(e));
                }
              }}
            >
              {t("Read as TSV", "按 TSV 读取")}
            </button>
          </div>
          <small>
            {t(
              "First 150 local matches per batch. TSV imports the first two columns as personal cards.",
              "每次取前 150 条本地匹配。TSV 将前两列导入为手写卡片。",
            )}
          </small>
          {body.trim() && body.length <= 14500 ? (
            <ModelPanel
              key={body}
              task={{ kind: "generate", body, zh }}
              done={(r) => {
                if ("items" in r) show(r.items, r.rejected);
              }}
            />
          ) : (
            <small>
              {t("Model drafts accept 1–14,500 characters.", "模型制卡支持 1 至 14500 个字符。")}
            </small>
          )}
        </div>
        <div class="stack">
          <div class="box stack">
            <h2>{t("Review drafts", "核对草稿")}</h2>
            <small role="status">
              {report ||
                t(
                  "Preview candidates before they enter your deck.",
                  "可逐张编辑问题和答案，然后加入当前卡组。",
                )}
            </small>
            {rows.length > 0 && (
              <>
                <label class="inline">
                  <input
                    type="checkbox"
                    checked={rows.length === selected.length}
                    onChange={(e) => preview(rows.map((r) => ({ ...r, use: e.currentTarget.checked })))}
                  />
                  {t("Select all", "全选")}
                </label>
                <button class="primary" disabled={!selected.length || busy} onClick={onSave}>
                  {t("Add selected", "加入卡组")} ({selected.length})
                </button>
              </>
            )}
          </div>
          {rows.map((r, i) => {
            const update = (patch: Partial<Candidate>) =>
              preview(rows.map((v, k) => (k === i ? { ...v, ...patch } : v)));
            return (
              <article class="box stack" key={i}>
                <label class="inline">
                  <input
                    type="checkbox"
                    checked={r.use}
                    onChange={(e) => update({ use: e.currentTarget.checked })}
                  />
                  {t("Include", "保留")} {i + 1}
                </label>
                <label>
                  {t("Question", "问题")}
                  <textarea
                    rows={2}
                    value={r.front}
                    onInput={(e) => update({ front: e.currentTarget.value })}
                  />
                </label>
                <label>
                  {t("Answer", "答案")}
                  <textarea
                    rows={3}
                    value={r.back}
                    onInput={(e) => update({ back: e.currentTarget.value })}
                  />
                </label>
                <label>
                  {t("Hint", "提示")}
                  <input value={r.hint} onInput={(e) => update({ hint: e.currentTarget.value })} />
                </label>
                {r.quote && <blockquote>{r.quote}</blockquote>}
              </article>
            );
          })}
        </div>
      </div>
    </>
  );
}
