import { render } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  Archive,
  BookCopy,
  ChartNoAxesColumn,
  ChevronDown,
  Database,
  Download,
  FilePlus2,
  Home,
  LibraryBig,
  Network,
  Plus,
  Upload,
  X,
} from "lucide-preact";
import { newDeck, parse, uid, validateLibrary } from "../src/types.ts";
import type { Deck, Library, Mode } from "../src/types.ts";
import { analyze } from "../src/schedule.ts";
import { importDeck, portable, tsv, worksheet } from "../src/sources.ts";
import { initial, sample } from "../src/sample.ts";
import { LangToggle, Shared, useApp } from "./shared.tsx";
import type { Lang, Page } from "./shared.tsx";
import { message, modelInfo, read, save } from "./client.ts";
import type { Model } from "./client.ts";
import { load, write } from "./store.ts";
import { Today, MapView, Progress } from "./dashboard.tsx";
import { Cards, Notes } from "./editor.tsx";
import { Practice } from "./practice.tsx";
import { Emblem } from "./illustration.tsx";
import "./style.css";

function Books() {
  const { lib, d, t, zh, alert, saveLib, saveDeck, busy, go } = useApp();
  const [title, name] = useState(""),
    [topic, topicName] = useState(t("Basics", "基础")),
    [daily, setDaily] = useState(String(lib.goal)),
    [label, relabel] = useState(d.title);
  const add = async (next: Deck) => {
    if (await saveLib({ ...lib, decks: [...lib.decks, next], active: next.id }))
      go(next.cards.length ? "today" : "notes");
  };
  const output = (file: string, value: unknown) => save(file, JSON.stringify(value, null, 2));
  return (
    <>
      <h1>{t("Library", "资料库")}</h1>
      <p>
        {t(
          "Stored in this browser profile. Download a backup before clearing site data.",
          "保存在本浏览器。清理站点数据前，请先导出完整备份。",
        )}
      </p>
      <div class="two equal">
        <div class="stack">
          <section class="box stack">
            <h2>{t("Your decks", "我的卡组")}</h2>
            {lib.decks.map((deck) => (
              <button
                class="split"
                aria-pressed={deck.id === d.id}
                key={deck.id}
                onClick={async () => {
                  if (await saveLib({ ...lib, active: deck.id })) go("today");
                }}
              >
                <b>{deck.title}</b>
                <small>
                  {deck.cards.length} {t("cards", "张卡片")}
                </small>
              </button>
            ))}
            <label>
              {t("Current deck title", "当前卡组名")}
              <input value={label} onInput={(e) => relabel(e.currentTarget.value)} />
            </label>
            <div class="line">
              <button
                disabled={!label.trim() || label === d.title || busy}
                onClick={() => saveDeck({ ...d, title: label })}
              >
                {t("Rename", "重命名")}
              </button>
              <button
                disabled={busy || lib.decks.length === 1}
                onClick={() => {
                  if (
                    !confirm(t("Remove this entire deck and its history?", "移除整个卡组和学习历史？"))
                  )
                    return;
                  const rest = lib.decks.filter((k) => k.id !== d.id);
                  void saveLib({ ...lib, active: rest[0].id, decks: rest });
                }}
              >
                {t("Remove deck", "删除卡组")}
              </button>
              <button
                disabled={busy || !d.history.length}
                onClick={() => {
                  if (confirm(t("Clear all attempts for the current deck?", "清空当前卡组的练习记录？")))
                    void saveDeck({ ...d, history: [] });
                }}
              >
                {t("Clear history", "清空历史")}
              </button>
            </div>
          </section>
          <section class="box stack">
            <h2>{t("New deck", "新卡组")}</h2>
            <label>
              {t("Title", "卡组标题")}
              <input value={title} onInput={(e) => name(e.currentTarget.value)} />
            </label>
            <label>
              {t("First topic", "首个章节")}
              <input value={topic} onInput={(e) => topicName(e.currentTarget.value)} />
            </label>
            <div class="line">
              <button
                disabled={!title.trim() || !topic.trim() || busy}
                class="primary"
                onClick={() => {
                  try {
                    void add(newDeck(title, topic));
                  } catch (e) {
                    alert(message(e));
                  }
                }}
              >
                <Plus size={16} />
                {t("Create deck", "创建卡组")}
              </button>
              <button onClick={() => add({ ...sample(zh), id: uid() })}>
                {t("Add demo copy", "添加示例副本")}
              </button>
            </div>
          </section>
        </div>
        <div class="stack">
          <section class="box stack">
            <h2>{t("Export deck", "导出当前卡组")}</h2>
            <p>
              {t(
                "Portable JSON contains cards and all source texts, without attempts. Review private material before sharing.",
                "便携 JSON 包括卡片和所有原文，不含作答历史。分享前请检查隐私。",
              )}
            </p>
            <div class="line">
              <button onClick={() => output("deck.json", portable(d))}>
                <Download size={16} />
                {t("Portable deck", "便携卡组")}
              </button>
              <button onClick={() => save("recallmint.tsv", tsv(d), "text/tab-separated-values")}>
                Anki TSV
              </button>
              <button onClick={() => save("worksheet.md", worksheet(d, zh), "text/markdown")}>
                {t("Worksheet", "练习卷")} · MD
              </button>
            </div>
          </section>
          <section class="box stack">
            <h2>{t("Backup & restore", "备份与恢复")}</h2>
            <p>
              {t(
                "A full backup includes every deck and all your written answers. A deck import creates a new copy. Restoring a backup replaces this library after confirmation.",
                "完整备份含全部卡组和个人作答。导入单卡组会创建副本，恢复完整备份将在确认后替换当前资料库。",
              )}
            </p>
            <div class="line">
              <button onClick={() => output("recallmint-backup.json", lib)}>
                <Archive size={16} />
                {t("Full backup", "完整备份")}
              </button>
              <label class="file">
                <Upload size={16} />
                {t("Import JSON", "导入 JSON")}
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const el = e.currentTarget;
                    const f = el.files?.[0];
                    if (!f) return;
                    try {
                      const data = await read(f, 128000000),
                        item = parse(data);
                      if (
                        typeof item === "object" &&
                        item &&
                        "format" in item &&
                        item.format === "recallmint/library-v1"
                      ) {
                        const backup = validateLibrary(item);
                        if (
                          confirm(
                            t(
                              "Replace the entire library with this backup?",
                              "使用这个备份替换整个资料库？",
                            ),
                          ) &&
                          (await saveLib(backup))
                        )
                          go("today");
                      } else await add(importDeck(data));
                    } catch (e) {
                      alert(message(e));
                    }
                    el.value = "";
                  }}
                />
              </label>
            </div>
          </section>
          <section class="box stack">
            <h2>{t("Daily card goal", "每日卡片目标")}</h2>
            <label>
              {t("Cards per deck (1–100)", "每组卡片数（1 至 100）")}
              <input
                type="number"
                min="1"
                max="100"
                value={daily}
                onInput={(e) => setDaily(e.currentTarget.value)}
              />
            </label>
            <button
              disabled={busy || Number(daily) === lib.goal}
              onClick={() => saveLib({ ...lib, goal: Number(daily) })}
            >
              {t("Save goal", "保存目标")}
            </button>
          </section>
        </div>
      </div>
    </>
  );
}
function Root({
  initialState,
  volatile,
  lang,
}: {
  initialState: Library;
  volatile: boolean;
  lang: boolean;
}) {
  const [lib, setLib] = useState(initialState),
    [zh, setZh] = useState(lang);
  const [page, setPage] = useState<Page>("today"),
    [now, tick] = useState(Date.now);
  const [error, alert] = useState(""),
    [busy, lock] = useState(false),
    saving = useRef(false);
  const [model, setModel] = useState<Model | null>(null),
    [focus, open] = useState<string>();
  const [session, begin] = useState<{ ids: string[]; mode: Mode; key: string }>({
    ids: [],
    mode: "review",
    key: "",
  });
  const d = lib.decks.find((x) => x.id === lib.active)!;
  const t: Lang = (en, cn) => (zh ? cn : en);
  const study = useMemo(() => analyze(d, now), [d, now]);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 30000);
    void modelInfo()
      .then(setModel)
      .catch(() => {});
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    document.documentElement.lang = t("en", "zh-CN");
  }, [zh]);
  const saveLib = async (value: Library) => {
    if (saving.current) return false;
    saving.current = true;
    lock(true);
    alert("");
    try {
      const next = validateLibrary({ ...value, revision: lib.revision + 1 });
      if (new Blob([JSON.stringify(next, null, 2)]).size > 126000000)
        throw new Error(
          t(
            "Library larger than 126 MB. Export and split it first.",
            "资料库超过 126 MB，请先导出并拆分。",
          ),
        );
      if (!volatile) await write(next);
      setLib(next);
      tick(Date.now());
      return true;
    } catch (e) {
      alert(message(e));
      return false;
    } finally {
      saving.current = false;
      lock(false);
    }
  };
  const saveDeck = (deck: Deck) =>
    saveLib({ ...lib, decks: lib.decks.map((c) => (c.id === deck.id ? deck : c)) });
  const go = (next: Page) => {
    setPage(next);
    open(undefined);
    alert("");
    tick(Date.now());
    window.scrollTo(0, 0);
  };
  const openCard = (id: string) => {
    go("cards");
    open(id);
  };
  const practice = (ids: string[], mode: Mode = "review") => {
    if (ids.length) {
      begin({ ids, mode, key: uid() });
      go("practice");
    }
  };
  const toggle = async () => {
    const alternate = lib.decks.find((k) => k.id === (zh ? "lumen-en" : "lumen-zh"));
    if (
      d.sample &&
      alternate &&
      ["lumen-en", "lumen-zh"].includes(d.id) &&
      !(await saveLib({ ...lib, active: alternate.id }))
    )
      return;
    location.hash = zh ? "en" : "zh";
    setZh(!zh);
    go("today");
  };
  const nav = [
    ["today", Home, t("Today", "今日")],
    ["map", Network, t("Topic map", "知识地图")],
    ["cards", BookCopy, t("Cards", "卡片")],
    ["progress", ChartNoAxesColumn, t("Progress", "进度")],
    ["library", LibraryBig, t("Library", "资料库")],
  ] as const;
  const train = page === "practice";
  return (
    <Shared.Provider
      value={{
        lib,
        d,
        t,
        zh,
        model,
        study,
        now,
        busy,
        saveDeck,
        saveLib,
        toggle,
        alert,
        go,
        practice,
        openCard,
      }}
    >
      <header>
        <div class="wrap header">
          <div class="brand">
            <Emblem />
            RecallMint
          </div>
          {!train && (
            <>
              <nav>
                {nav.map(([id, Icon, label]) => (
                  <button
                    key={id}
                    aria-current={page === id ? "page" : undefined}
                    onClick={() => go(id)}
                  >
                    <Icon size={17} />
                    {label}
                  </button>
                ))}
              </nav>
              <div class="line">
                <LangToggle />
                <button class="add" onClick={() => go("notes")}>
                  <FilePlus2 size={16} />
                  {t("Add notes", "导入笔记")}
                </button>
              </div>
            </>
          )}
        </div>
      </header>
      <main class="wrap">
        {error && (
          <div role="alert" class="warning split sticky">
            {error}
            <button onClick={() => alert("")} aria-label={t("Dismiss", "关闭")}>
              <X size={16} />
            </button>
          </div>
        )}
        {volatile && (
          <div class="warning">
            {t(
              "Storage unavailable. Export a backup before closing this tab.",
              "浏览器存储不可用，请关闭前导出备份。",
            )}
          </div>
        )}
        {!train && (
          <div class="split deck">
            <div class="line">
              <div class="switch">
                <BookCopy size={18} />
                <select
                  aria-label={t("Active deck", "当前卡组")}
                  value={d.id}
                  onChange={async (e) => {
                    if (await saveLib({ ...lib, active: e.currentTarget.value })) go("today");
                  }}
                >
                  {lib.decks.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.title}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} />
              </div>
              {d.sample && <small class="tag">{t("Sample deck", "示例卡组")}</small>}
            </div>
            <small class="inline">
              <Database size={14} />
              {volatile ? t("Temporary", "临时模式") : t("On this device", "仅保存在本机")}
            </small>
          </div>
        )}
        <div key={d.id}>
          {page === "today" ? (
            <Today />
          ) : page === "map" ? (
            <MapView />
          ) : page === "progress" ? (
            <Progress />
          ) : page === "cards" ? (
            <Cards open={focus} />
          ) : page === "library" ? (
            <Books />
          ) : page === "notes" ? (
            <Notes />
          ) : (
            <Practice ids={session.ids} mode={session.mode} key={session.key} />
          )}
        </div>
      </main>
      <footer class="wrap split">
        <small>
          {t(
            "RecallMint · Your library stays in this browser.",
            "RecallMint · 资料库保存在这个浏览器。",
          )}
        </small>
        <a target="_blank" rel="noreferrer" href="https://github.com/cybom/recallmint">
          GitHub ↗
        </a>
      </footer>
    </Shared.Provider>
  );
}
async function boot() {
  const lang = location.hash === "#zh" || (!location.hash && navigator.language.startsWith("zh"));
  let lib: Library,
    volatile = false;
  try {
    lib = await load(lang);
    const alt = lib.decks.find((k) => k.id === (lang ? "lumen-zh" : "lumen-en"));
    if (location.hash && alt && ["lumen-zh", "lumen-en"].includes(lib.active)) lib.active = alt.id;
  } catch {
    lib = initial(lang);
    volatile = true;
  }
  render(<Root initialState={lib} volatile={volatile} lang={lang} />, document.getElementById("app")!);
}
void boot();
