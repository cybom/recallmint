import { createContext } from "preact";
import { useContext, useEffect, useState } from "preact/hooks";
import { Check, ExternalLink, Languages, LoaderCircle, Quote, Sparkles, X } from "lucide-preact";
import { buildMessages, acceptAnswer } from "../src/model.ts";
import type { PromptRequest, Feedback, DraftList } from "../src/model.ts";
import type { Library, Deck, Card } from "../src/types.ts";
import type { Model } from "./client.ts";
import { assist, message } from "./client.ts";
import { evidence } from "../src/sources.ts";
import type { Memory, Study } from "../src/schedule.ts";
export type Page = "today" | "map" | "cards" | "progress" | "library" | "notes" | "practice";
export type Lang = (en: string, zh: string) => string;
export type App = {
  zh: boolean;
  t: Lang;
  lib: Library;
  d: Deck;
  study: Study;
  model: Model | null;
  go: (page: Page) => void;
  now: number;
  toggle: () => void;
  busy: boolean;
  saveDeck: (d: Deck) => Promise<boolean>;
  saveLib: (l: Library) => Promise<boolean>;
  alert: (s: string) => void;
  practice: (ids: string[], mode?: "review" | "sprint" | "exam") => void;
  openCard: (id: string) => void;
};
export const Shared = createContext<App>(null!);
export const useApp = () => useContext(Shared);
export const pct = (ratio: number) => Math.round(100 * ratio) + "%";
export function date(at: number, zh: boolean, clock = false) {
  return new Date(at).toLocaleString(zh ? "zh-CN" : "en-US", {
    month: "short",
    day: "numeric",
    ...(clock ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}
export function statusLabel(m: Memory, t: Lang) {
  return m.stale
    ? t("Check source", "核对资料")
    : m.blind
      ? t("Confident miss", "自信答错")
      : !m.last
        ? t("New card", "新卡")
        : m.last.grade === "partial"
          ? t("Incomplete", "部分记得")
          : m.last.grade === "miss"
            ? t("Retry", "重试")
            : m.mastered
              ? t("Retained", "巩固")
              : t("Learning", "学习中");
}
export function LangToggle() {
  const { toggle, zh } = useApp();
  return (
    <button class="soft" onClick={toggle}>
      <Languages size={16} />
      {zh ? "EN" : "中文"}
    </button>
  );
}
export function SourceQuote({ c }: { c: Card }) {
  const { d, t } = useApp(),
    e = evidence(d, c);
  if (!e) return <p class="muted">{t("Personal card without a source", "手写卡片，没有关联原文")}</p>;
  return (
    <details class="quote" open>
      <summary>
        <Quote size={15} /> {e.source.title} ·{" "}
        {e.found ? "P" + e.page + " / L" + e.line : t("Source changed", "资料已变更")}
      </summary>
      <p class="pre">
        {e.lead}
        <mark>{c.quote}</mark>
        {e.trail}
      </p>
      {e.multiple && (
        <small>
          {t(
            "This passage occurs more than once. Showing the first match.",
            "原文中出现多次，此处定位到第一处。",
          )}
        </small>
      )}
    </details>
  );
}
export function ModelPanel({
  task,
  done,
}: {
  task: PromptRequest;
  done: (r: DraftList | Feedback) => void;
}) {
  const { model, t } = useApp();
  const [raw, setRaw] = useState(""),
    [error, setError] = useState(""),
    [pending, setPending] = useState<AbortController | null>(null);
  useEffect(() => () => pending?.abort(), [pending]);
  const prompt = () =>
    buildMessages(task)
      .map((m) => m.content)
      .join("\n\n");
  const run = async () => {
    const c = new AbortController();
    setPending(c);
    setError("");
    try {
      const v = await assist<DraftList | Feedback>(task, c.signal);
      if (!c.signal.aborted) done(v);
    } catch (e) {
      if (!c.signal.aborted) setError(message(e));
    } finally {
      setPending(null);
    }
  };
  return (
    <div class="ai">
      <b class="inline">
        <Sparkles size={16} />
        {task.kind === "generate"
          ? t("Draft with a model", "用模型生成草稿")
          : t("Get a second explanation", "请模型再讲一次")}
      </b>
      {model ? (
        <>
          <p>
            {model.model} · {model.hostname} ·{" "}
            {model.remote ? t("External provider", "外部服务") : t("Local provider", "本机模型")}
          </p>
          <small>
            {task.kind === "generate"
              ? t("Sends this note on request.", "点击后发送这份笔记。")
              : t(
                  "Sends your answer, question, reference and quote on request.",
                  "点击后发送作答、题目、参考答案和引文。",
                )}
          </small>
          {pending ? (
            <button onClick={() => pending.abort()}>
              <LoaderCircle class="spin" size={15} />
              {t("Cancel", "取消")}
            </button>
          ) : (
            <button onClick={run}>{t("Send to model", "发送到模型")}</button>
          )}
        </>
      ) : (
        <p>
          {t("For direct inference, run the", "直连模型请运行")}{" "}
          <a href="https://github.com/cybom/recallmint#local-ai" target="_blank" rel="noreferrer">
            {t("local app", "本机应用")} <ExternalLink size={13} />
          </a>
          {t(". You can also use a model manually.", "。也可手动使用模型。")}
        </p>
      )}
      <details>
        <summary>{t("View prompt & import a response", "查看提示词并粘贴返回值")}</summary>
        <small>
          {t("Check for private information before sharing.", "分享前请检查是否含有隐私信息。")}
        </small>
        <label>
          {t("Prompt", "提示词")}
          <textarea rows={4} readOnly onFocus={(e) => e.currentTarget.select()} value={prompt()} />
        </label>
        <label>
          {t("Model JSON", "模型 JSON")}
          <textarea rows={3} value={raw} onInput={(e) => setRaw(e.currentTarget.value)} />
        </label>
        <button
          disabled={!raw.trim() || !!pending}
          onClick={() => {
            try {
              done(acceptAnswer(task, raw));
              setError("");
            } catch (e) {
              setError(message(e));
            }
          }}
        >
          <Check size={15} />
          {t("Check response", "检查输出")}
        </button>
      </details>
      {error && (
        <div role="alert" class="warning">
          {error}{" "}
          <button aria-label={t("Dismiss", "关闭")} onClick={() => setError("")}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
