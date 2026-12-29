import { useState, useEffect } from "preact/hooks";
import { ArrowRight, Check, ChevronRight, Lightbulb, Timer, Undo2, X } from "lucide-preact";
import type { Attempt, Confidence, Grade, Mode } from "../src/types.ts";
import type { Feedback } from "../src/model.ts";
import { nextDue, score } from "../src/schedule.ts";
import { ModelPanel, pct, SourceQuote, useApp } from "./shared.tsx";
import { worksheet } from "../src/sources.ts";
import { save } from "./client.ts";

type Entry = Omit<Attempt, "grade">;
export function Practice({ ids, mode }: { ids: string[]; mode: Mode }) {
  const { t, d, busy, go, study: s, practice } = useApp();
  const app = useApp();
  const [i, setI] = useState(0),
    [start, setStart] = useState(Date.now);
  const [answers, setAnswers] = useState<Entry[]>([]),
    [rated, setRated] = useState<Attempt[]>([]);
  const [answer, setAnswer] = useState(""),
    [confidence, choose] = useState<Confidence | null>(null);
  const [revealed, setReveal] = useState(false),
    [hint, setHint] = useState(false),
    [feedback, setFeedback] = useState<Feedback | null>(null);
  const [until] = useState(() => Date.now() + ids.length * 60000),
    [now, tick] = useState(Date.now);
  const exam = mode === "exam",
    done = rated.length === ids.length;
  const card = d.cards.find((c) => c.id === ids[i])!;
  const m = s.states.find((m) => m.card.id === card.id)!;
  const chapter = d.chapters.find((c) => c.id === card.topic)!;
  const row = (at: number): Entry => ({
    at,
    card: card.id,
    confidence: confidence ?? 1,
    answer: answer.trim(),
    mode,
    duration: Math.min(86400000, Math.max(0, at - start)),
  });
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  const timedOut = exam && !seconds && !revealed;
  const reset = (index: number) => {
    setI(index);
    setStart(Date.now());
    setAnswer("");
    choose(null);
    setHint(false);
    setFeedback(null);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    if (!exam || revealed) return;
    const id = setInterval(() => tick(Date.now()), 400);
    return () => clearInterval(id);
  }, [exam, revealed]);
  const submit = () => {
    if (!confidence) return;
    const at = Date.now();
    if (exam && at >= until) {
      tick(at);
      return;
    }
    setAnswers([...answers, row(at)]);
    if (!exam) {
      setReveal(true);
      return;
    }
    if (i === ids.length - 1) {
      setReveal(true);
      reset(0);
    } else reset(i + 1);
  };
  const grade = async (g: Grade) => {
    const entry = { ...answers[i], grade: g };
    if (!(await app.saveDeck({ ...d, history: [...d.history, entry] }))) return;
    setRated([...rated, entry]);
    if (i < ids.length - 1) {
      reset(i + 1);
      setReveal(exam);
    } else window.scrollTo(0, 0);
  };
  const leave = () => {
    if (
      done ||
      (!answer && !answers.length) ||
      confirm(
        t(
          "Leave this session? Graded answers are saved. Unrated answers will be lost.",
          "退出练习？已评分的作答会保留，未评分作答将丢失。",
        ),
      )
    )
      go("today");
  };
  const missed = rated.filter((r) => r.grade !== "correct");
  const subtitle = exam
    ? t("Mock exam", "模拟测试")
    : mode === "review"
      ? t("Daily review", "每日复习")
      : t("Practice", "自主练习");
  if (done)
    return (
      <section class="box practice stack">
        <span class="eyebrow">
          <Check size={17} />
          {subtitle}
        </span>
        <h1>{t("Session complete", "本轮完成")}</h1>
        <h2>
          {pct(rated.reduce((sum, r) => sum + score(r.grade), 0) / rated.length)} ·{" "}
          {rated.length - missed.length}/{rated.length} {t("fully correct", "完全正确")}
        </h2>
        <p>
          {t(
            "Partial answers earn half credit here. Only fully correct recall grows your interval.",
            "本轮得分中部分答对计半分，只有完全正确才延长复习间隔。",
          )}
        </p>
        <div class="line">
          <button class="primary" onClick={() => go("today")}>
            {t("Back to today", "返回今日")}
            <ArrowRight size={15} />
          </button>
          {!!missed.length && (
            <>
              <button
                onClick={() =>
                  practice(
                    missed.map((r) => r.card),
                    "sprint",
                  )
                }
              >
                <Undo2 size={15} />
                {t("Practice misses", "重练错题")}
              </button>
              <button
                onClick={() =>
                  save(
                    "retry.md",
                    worksheet(
                      d,
                      app.zh,
                      missed.map((r) => r.card),
                    ),
                    "text/markdown",
                  )
                }
              >
                {t("Missed questions · Markdown", "错题本 · Markdown")}
              </button>
            </>
          )}
        </div>
        {rated.map((r, j) => (
          <details key={r.card} class="history">
            <summary>
              {r.grade === "correct" ? "✓" : r.grade === "partial" ? "½" : "×"}{" "}
              {d.cards.find((c) => c.id === r.card)?.front}
            </summary>
            <p>{answers[j].answer || t("Oral recall", "口头作答")}</p>
            <b>{d.cards.find((c) => c.id === r.card)?.back}</b>
          </details>
        ))}
      </section>
    );
  const hintNext = (g: Grade) => {
    const a = answers[i];
    if (g === "correct" && m.last?.grade === "correct" && a.at - m.last.at < 43200000)
      return t("Check history", "按历史排期");
    const schedule = nextDue({ ...a, grade: g }, m.days, m.streak);
    return schedule.days
      ? schedule.days + t("d", " 天")
      : g === "partial"
        ? t("3h", "3 小时")
        : (a.confidence === 3 ? "5" : "12") + t("m", " 分钟");
  };
  return (
    <section class="practice stack">
      <div class="split">
        <span class="eyebrow">
          {subtitle} · {i + 1} / {ids.length}
        </span>
        {exam && !revealed && (
          <b class="inline">
            <Timer size={17} /> {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </b>
        )}
        <button onClick={leave} class="round" aria-label={t("Exit session", "退出练习")}>
          <X size={18} />
        </button>
      </div>
      <div class="bar">
        <i style={{ width: pct((i + (revealed ? 1 : 0)) / ids.length) }} />
      </div>
      <article class="box stack large" key={card.id}>
        <span class="eyebrow">{chapter.name}</span>
        <h1 class="question">{card.front}</h1>
        {!revealed ? (
          <>
            {!exam && card.hint && (
              <div>
                <button class="link" onClick={() => setHint(!hint)}>
                  <Lightbulb size={16} />
                  {hint ? t("Hide hint", "隐藏提示") : t("Show hint", "显示提示")}
                </button>
                {hint && <p>{card.hint}</p>}
              </div>
            )}
            <label>
              {t("Your answer", "你的回答")}
              <textarea
                rows={4}
                maxLength={2000}
                disabled={timedOut}
                value={answer}
                placeholder={
                  exam
                    ? t("Write your answer before moving on.", "作答后再进入下一题。")
                    : t("Type here or recall aloud…", "可写下答案，也可以口头回忆…")
                }
                onInput={(e) => setAnswer(e.currentTarget.value)}
              />
            </label>
            {timedOut ? (
              <div class="warning stack">
                {t(
                  "Time is up. Untouched questions get low confidence. Grade them when reviewing.",
                  "时间到。未完成题默认标为低把握，核对时请自行评分。",
                )}
                <button
                  onClick={() => {
                    const end = ids.slice(i).map((id, j) => ({
                      ...row(until),
                      card: id,
                      answer: j ? "" : answer.trim(),
                      confidence: j ? (1 as const) : (confidence ?? 1),
                      duration: j ? 0 : row(until).duration,
                    }));
                    setAnswers([...answers, ...end]);
                    reset(0);
                    setReveal(true);
                  }}
                >
                  {t("Check answers", "核对答案")}
                </button>
              </div>
            ) : (
              <>
                <fieldset>
                  <legend>{t("How sure are you?", "你有多大把握？")}</legend>
                  <div class="choices">
                    {([1, 2, 3] as const).map((v, j) => (
                      <button key={v} aria-pressed={confidence === v} onClick={() => choose(v)}>
                        {[t("Guess", "猜的"), t("Unsure", "不确定"), t("Certain", "有把握")][j]}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <button
                  class="primary"
                  disabled={!confidence || (exam && !answer.trim())}
                  onClick={submit}
                >
                  {!exam
                    ? t("Reveal answer", "查看答案")
                    : i + 1 === ids.length
                      ? t("Finish & grade", "交卷并自评")
                      : t("Next question", "下一题")}
                  <ChevronRight size={16} />
                </button>
                <small>
                  {exam
                    ? t(
                        "Answers stay hidden until the end. Grade every question to save it.",
                        "交卷后统一查看答案，逐题自评后保存。",
                      )
                    : t(
                        "Pick your confidence before revealing the answer.",
                        "选择把握程度后即可查看答案。",
                      )}
                </small>
              </>
            )}
          </>
        ) : (
          <>
            <div>
              <small>
                {t("Your answer", "你的回答")} · {t("Confidence", "把握")} {answers[i].confidence}/3
              </small>
              <p class="pre">{answers[i].answer || t("No written response", "未填写文字答案")}</p>
            </div>
            <div class="answer">
              <b>{t("Reference answer", "参考答案")}</b>
              <p class="pre">{card.back}</p>
            </div>
            <SourceQuote c={card} />
            {answers[i].answer && card.quote && (
              <ModelPanel
                task={{
                  kind: "tutor",
                  question: card.front,
                  reference: card.back,
                  quote: card.quote,
                  reply: answers[i].answer,
                  zh: app.zh,
                }}
                done={(r) => {
                  if ("insight" in r) setFeedback(r);
                }}
              />
            )}
            {feedback && (
              <div class="answer">
                <p>{feedback.insight}</p>
                <blockquote>{feedback.quote}</blockquote>
                <b>{feedback.followup}</b>
              </div>
            )}
            <fieldset disabled={busy}>
              <legend>{t("Grade your recall", "为本次回忆评分")}</legend>
              <div class="choices">
                {(["miss", "partial", "correct"] as const).map((g, j) => (
                  <button key={g} class={["peach", "yellow", "mint"][j]} onClick={() => grade(g)}>
                    <b>{[t("Missed", "答错"), t("Partial", "部分答对"), t("Correct", "答对")][j]}</b>
                    <small>{hintNext(g)}</small>
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}
      </article>
    </section>
  );
}
