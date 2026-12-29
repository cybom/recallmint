import { readFile, stat } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { connection, createLocalServer } from "../src/server.ts";
import { buildMessages, acceptAnswer } from "../src/model.ts";
import { expect, newDeck, parse, validateDeck } from "../src/types.ts";
import { localDrafts, withSource, worksheet, tsv } from "../src/sources.ts";
import { analyze, calibration } from "../src/schedule.ts";
import { sample } from "../src/sample.ts";

const output = (v: unknown) => process.stdout.write(JSON.stringify(v, null, 2) + "\n");
async function main() {
  const {
    values: v,
    positionals: [command = "serve", file],
  } = parseArgs({
    allowPositionals: true,
    options: {
      port: { type: "string", default: "4391" },
      zh: { type: "boolean" },
      title: { type: "string" },
      ai: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  const zh = !!v.zh;
  if (v.help) {
    console.log(
      "recallmint serve [--port 4391] | sample [--zh] | create note.md [--ai] [--zh] [--title TITLE] | check deck.json | worksheet deck.json [--zh] | anki deck.json",
    );
    return;
  }
  if (command === "serve") {
    const port = Number(v.port);
    expect(Number.isInteger(port) && port > 0 && port <= 65535, "Invalid port");
    const server = createLocalServer();
    server.on("error", () => {
      console.error("Cannot bind to this loopback port.");
      process.exitCode = 1;
    });
    server.listen(port, "127.0.0.1", () => console.log("RecallMint at http://127.0.0.1:" + port + "/"));
    return;
  }
  if (command === "sample") {
    output(sample(zh));
    return;
  }
  expect(file, "Choose an input file. Use --help for commands.");
  const info = await stat(file);
  expect(info.isFile() && info.size < 128000000, "Input must be a file under 128 MB.");
  const raw = new TextDecoder("utf-8", { fatal: true }).decode(await readFile(file));
  if (command === "create") {
    const deck = newDeck(v.title || basename(file), zh ? "基础" : "Basics");
    let rows = localDrafts(raw, zh);
    if (v.ai) {
      const input = { kind: "generate", body: raw, zh };
      const client = connection();
      console.error("Sending the note to", client.info.hostname, client.info.model);
      const result = acceptAnswer(input, await client.infer(buildMessages(input)));
      expect("items" in result, "Model did not return draft cards");
      rows = result.items;
      console.error(result.rejected, "drafts rejected. Review remaining answers before use.");
    }
    output(withSource(deck, basename(file), raw, deck.chapters[0].id, rows));
    return;
  }
  const deck = validateDeck(parse(raw));
  if (command === "worksheet") {
    process.stdout.write(worksheet(deck, zh));
    return;
  }
  if (command === "anki") {
    process.stdout.write(tsv(deck));
    return;
  }
  expect(command === "check", "Unknown command. See --help.");
  const report = analyze(deck, Date.now());
  const stale = report.states.filter((m) => m.stale).map((m) => m.card.id);
  output({
    title: deck.title,
    cards: deck.cards.length,
    paused: stale,
    scheduledNow: report.plan.map((m) => m.card.id),
    waiting: report.delayed,
    calibration: calibration(deck.history),
  });
  if (stale.length) process.exitCode = 2;
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : "Command failed.");
  process.exitCode = 1;
});
