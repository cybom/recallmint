import {
  ArrowRight,
  ArrowUpRight,
  BookMarked,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  GraduationCap,
  Layers,
  LockKeyhole,
  NotebookPen,
  Play,
  Sprout,
  Timer,
  Zap,
} from "lucide-preact";
import { useState } from "preact/hooks";
import { calibration, dayStats, forecast, sessionCards } from "../src/schedule.ts";
import { layers } from "../src/types.ts";
import { date, useApp, pct, statusLabel } from "./shared.tsx";
import { Garden } from "./illustration.tsx";
export function Today() {
  const { d, study: s, t, lib, go, practice, openCard } = useApp();
  const missed = s.states.filter((m) => m.blind && !m.stale).length;
  const mastered = s.states.filter((m) => m.mastered).length;
  const stale = s.states.filter((m) => m.stale).length;
  const all = s.states.length - stale;
  const n = Math.min(Math.max(lib.goal - s.today, 1), s.plan.length);
  const sprint = sessionCards(s.states, 5, "sprint"),
    exam = sessionCards(s.states, 10, "exam");
  return (
    <>
      <section class="hero">
        <div class="heroText">
          <div class="eyebrow">
            <Sprout size={18} />
            {t("Daily review", "每日复习")}
          </div>
          <h1>
            {s.plan.length ? (
              <>
                {t("Time to tend", "今日待复习 ")}
                {!s.plan.length ? null : (
                  <>
                    <br class="englishBreak" />
                    <em>
                      {s.plan.length} {t(s.plan.length === 1 ? "card" : "cards", "张卡片")}
                    </em>
                    {t(".", "")}
                  </>
                )}
              </>
            ) : all ? (
              t("All caught up.", "今日复习已完成。")
            ) : (
              t("Grow your first deck.", "开始制作卡片。")
            )}
          </h1>
          <p>
            {missed
              ? t(
                  `Start with ${missed} confident ${missed === 1 ? "miss" : "misses"}.${s.plan.length ? " About " + Math.ceil(s.plan.length * 0.7) + " minutes in total." : ""}`,
                  `优先巩固 ${missed} 道自信答错的题。${s.plan.length ? "预计共 " + Math.ceil(s.plan.length * 0.7) + " 分钟。" : ""}`,
                )
              : s.plan.length
                ? t("One question at a time. Recall before you reveal.", "一次一道题，先回忆再揭晓。")
                : t("Try a practice set or add more material.", "可以自由练习，也可以添加新资料。")}
          </p>
          <div class="line">
            {s.plan.length ? (
              <button class="primary" onClick={() => practice(s.plan.slice(0, n).map((m) => m.card.id))}>
                {t("Start review", "开始复习")} <ArrowRight size={18} />
              </button>
            ) : (
              <button class="primary" onClick={() => go("notes")}>
                <NotebookPen size={18} />
                {t("Add notes", "添加笔记")}
              </button>
            )}
            <small>
              {s.today} / {lib.goal} {t("today", "今日已学")}
            </small>
          </div>
        </div>
        <Garden />
      </section>
      {!!stale && (
        <div class="warning line">
          <CircleAlert size={17} />
          {t(
            `${stale} cards paused after their sources changed.`,
            `资料已变更，${stale} 张卡片暂停复习。`,
          )}
          <button onClick={() => openCard(s.states.find((m) => m.stale)!.card.id)}>
            {t("Repair quote", "修复引文")}
          </button>
        </div>
      )}
      <div class="two">
        <section class="box">
          <div class="split">
            <h2>{t("Up next", "复习队列")}</h2>
            <button class="link" onClick={() => go("cards")}>
              {t("All cards", "全部卡片")} <ChevronRight size={16} />
            </button>
          </div>
          {s.plan.slice(0, 4).map((m, i) => (
            <button key={m.card.id} class="queue" onClick={() => practice([m.card.id])}>
              <span class={"number " + (m.blind ? "peach" : "")}>{String(i + 1).padStart(2, "0")}</span>
              <span>
                <strong>{m.card.front}</strong>
                <small>{d.chapters.find((c) => c.id === m.card.topic)?.name}</small>
              </span>
              <span class={"tag " + (m.blind ? "peach" : "")}>{statusLabel(m, t)}</span>
              <ChevronRight size={15} />
            </button>
          ))}
          {!s.plan.length && (
            <p class="empty">{t("Your review queue is empty.", "复习队列目前为空。")}</p>
          )}
          {!!s.delayed && (
            <small>
              {t(
                `${s.delayed} new cards are waiting on prerequisites.`,
                `另有 ${s.delayed} 张新卡需先学习前置章节。`,
              )}
            </small>
          )}
          {s.plan.length > 4 && (
            <small>
              + {s.plan.length - 4} {t("more in this queue", "张待复习卡片")}
            </small>
          )}
        </section>
        <div class="stack">
          <section class="box">
            <div class="split">
              <h2>{t("Deck progress", "卡组进度")}</h2>
              <button
                class="round"
                aria-label={t("View progress", "查看进度")}
                onClick={() => go("progress")}
              >
                <ArrowUpRight size={19} />
              </button>
            </div>
            <div class="stats">
              <div class="ring" style={{ "--ratio": pct(mastered / (d.cards.length || 1)) }}>
                <b>{pct(mastered / (d.cards.length || 1))}</b>
              </div>
              <div class="stack tight">
                <b>
                  {mastered} / {d.cards.length} {t("retained", "已巩固")}
                </b>
                <small>{t("Two spaced, correct answers", "至少间隔 12 小时，连续两次答对")}</small>
                <button class="link" onClick={() => go("map")}>
                  {t("Explore topic map", "查看知识地图")} <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </section>
          <section class="modes">
            <button disabled={!all} class="lilac" onClick={() => practice(sprint, "sprint")}>
              <Zap size={21} />
              <b>{t("Weak spots", "薄弱项训练")}</b>
              <small>
                {sprint.length} {t("targeted cards", "张针对练习")}
              </small>
            </button>
            <button disabled={!all} class="yellow" onClick={() => practice(exam, "exam")}>
              <Timer size={21} />
              <b>{t("Mock exam", "模拟测试")}</b>
              <small>
                {exam.length} {t("questions", "道题")} · {exam.length} {t("min", "分钟")}
              </small>
            </button>
          </section>
        </div>
      </div>
    </>
  );
}

export function MapView() {
  const { d, study: s, t, openCard, practice, go } = useApp();
  const [topic, select] = useState(d.chapters[0].id);
  const active = s.topics.find((m) => m.topic.id === topic) ?? s.topics[0];
  const cards = s.states.filter((m) => m.card.topic === active.topic.id);
  const ids = cards.filter((m) => !m.stale).map((m) => m.card.id);
  return (
    <>
      <h1>{t("Topic map", "知识地图")}</h1>
      <p>
        {t(
          "One active correct answer in each prerequisite opens new cards. You can practice any topic manually.",
          "每个前置章节至少有一题最近答对，才会安排后续新卡。可随时选择章节自主练习。",
        )}
      </p>
      <div class="two">
        <section class="box">
          {layers(d.chapters).map((row, i) => (
            <div class="level" key={i}>
              <span class="eyebrow">
                <Layers size={15} /> {t("Stage", "阶段")} {i + 1}
              </span>
              <div class="tiles">
                {row.map((c) => {
                  const r = s.topics.find((p) => p.topic.id === c.id)!;
                  return (
                    <button
                      key={c.id}
                      class="tile"
                      aria-pressed={c.id === topic}
                      onClick={() => select(c.id)}
                    >
                      <span class="split">
                        <b>{c.name}</b>
                        {r.available ? <BookMarked size={18} /> : <LockKeyhole size={18} />}
                      </span>
                      <span class="bar">
                        <i style={{ width: pct(r.ratio) }} />
                      </span>
                      <small>
                        {r.learned}/{r.total} {t("retained", "巩固")} ·{" "}
                        {r.available ? t("Open", "已解锁") : t("Pending", "待解锁")}
                      </small>
                      {!!c.requires.length && (
                        <small>
                          ↳ {c.requires.map((x) => d.chapters.find((r) => r.id === x)?.name).join(" + ")}
                        </small>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
        <section class="box stack">
          <h2>{active.topic.name}</h2>
          {!!active.missing.length && (
            <div class="warning">
              {t("First practice", "建议先学")}{" "}
              {active.missing.map((id) => (
                <button key={id} onClick={() => select(id)}>
                  {d.chapters.find((c) => c.id === id)?.name}
                </button>
              ))}
            </div>
          )}
          <button class="primary" disabled={!ids.length} onClick={() => practice(ids, "sprint")}>
            <Play size={16} />
            {t("Practice topic", "练习本章")}
          </button>
          {cards.map((m) => (
            <button class="flat" key={m.card.id} onClick={() => openCard(m.card.id)}>
              {m.card.front}
              <small>{statusLabel(m, t)}</small>
            </button>
          ))}
          <button onClick={() => go("cards")}>{t("Edit topics and cards", "编辑章节和卡片")}</button>
        </section>
      </div>
    </>
  );
}
export function Progress() {
  const { t, d, study: s, zh, now, openCard, practice } = useApp();
  const daily = dayStats(d, now),
    days = forecast(s.states, now);
  const high = Math.max(...days, 1);
  const misses = s.states.filter((m) => m.blind && !m.stale);
  return (
    <>
      <h1>{t("Learning history", "学习记录")}</h1>
      <div class="two equal">
        <section class="box stack">
          <h2>{t("Confidence vs. accuracy", "把握与正确率")}</h2>
          <small>
            {t(
              "Self-graded attempts. Partial answers count as incomplete.",
              "根据所有自评记录计算。部分答对不计为正确。",
            )}
          </small>
          {calibration(d.history).map((m, i) => (
            <div key={i}>
              <div class="split">
                <b>{[t("Guess", "猜测"), t("Unsure", "不太确定"), t("Certain", "很有把握")][i]}</b>
                <span>
                  {m.correct}/{m.n} · {m.ratio === null ? "—" : pct(m.ratio)}
                </span>
              </div>
              <div class="bar">
                <i style={{ width: pct(m.ratio ?? 0) }} />
              </div>
            </div>
          ))}
          <div class="line">
            <button
              disabled={!misses.length}
              onClick={() =>
                practice(
                  misses.map((m) => m.card.id),
                  "sprint",
                )
              }
            >
              <GraduationCap size={16} />
              {t("Revisit confident misses", "重练自信答错题")} ({misses.length})
            </button>
          </div>
        </section>
        <section class="box stack">
          <h2>{t("Next 7 days", "未来七天")}</h2>
          <div class="bars">
            {days.map((v, i) => (
              <div key={i}>
                <b>{v}</b>
                <i style={{ height: 3 + (80 * v) / high + "px" }} />
                <small>{i === 0 ? t("Now", "今") : t("+" + i, "+" + i)}</small>
              </div>
            ))}
          </div>
          <small>
            {t(
              "Scheduled reviews only. Overdue cards appear today. New cards excluded.",
              "仅统计已排期的复习。逾期题归到今天，不含新卡。",
            )}
          </small>
        </section>
        <section class="box stack">
          <h2>{t("Last 28 days", "最近 28 天")}</h2>
          <div class="calendar">
            {daily.map(({ at, n, correct }) => (
              <div key={at} title={date(at, zh) + " · " + correct + "/" + n} class={n ? "active" : ""}>
                <small>{new Date(at).getDate()}</small>
                <b>{n || "–"}</b>
              </div>
            ))}
          </div>
          <small>
            {t("Attempts per day, including sprints and exams.", "每天作答次数，包含训练与测试。")}
          </small>
        </section>
        <section class="box">
          <h2>{t("Recent answers", "最近作答")}</h2>
          {[...d.history]
            .reverse()
            .slice(0, 12)
            .map((r, i) => (
              <details class="history" key={i}>
                <summary>
                  {r.grade === "correct" ? <Check size={15} /> : <Clock3 size={15} />}{" "}
                  {d.cards.find((c) => c.id === r.card)?.front}
                </summary>
                <small>
                  {date(r.at, zh, true)} · {Math.round(r.duration / 1000)}s · {t("Confidence", "把握")}{" "}
                  {r.confidence}/3 ·{" "}
                  {r.grade === "miss"
                    ? t("Miss", "答错")
                    : r.grade === "partial"
                      ? t("Partial", "部分答对")
                      : t("Correct", "答对")}
                </small>
                <p class="pre">{r.answer || t("Oral recall", "口头作答")}</p>
                <button onClick={() => openCard(r.card)}>{t("View card", "查看卡片")}</button>
              </details>
            ))}
          {!d.history.length && <p>{t("No attempts yet.", "暂无记录。")}</p>}
        </section>
      </div>
    </>
  );
}
