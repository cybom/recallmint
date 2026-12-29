import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { connection, createLocalServer } from "../src/server.ts";
const headers = { "Content-Type": "application/json", "X-Local-App": "recallmint" };
const info = { model: "lab", hostname: "localhost", remote: false };
const env = { RECALLMINT_MODEL: "lab" };
const input = { kind: "generate", body: "A moon." };
const reply = { cards: [] };
async function withServer(infer, fn) {
  const server = createLocalServer({ info, infer });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  try {
    await fn(base);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
test("requires HTTPS and explicit permission for remote model destinations", () => {
  for (const RECALLMINT_BASE_URL of [
    "https://api.example.com",
    "http://api.example.com",
    "file:///z",
    "http://me:pwd@localhost/api",
    "http://localhost/path?x",
  ]) {
    assert.throws(() => connection({ ...env, RECALLMINT_BASE_URL }));
  }
  assert.throws(() =>
    connection({ ...env, RECALLMINT_BASE_URL: "http://api.example.com", RECALLMINT_ALLOW_REMOTE: "1" }),
  );
  assert.equal(
    connection({
      ...env,
      RECALLMINT_BASE_URL: "https://api.example.com/v1",
      RECALLMINT_ALLOW_REMOTE: "1",
    }).info.remote,
    true,
  );
});
test("adapter keeps secrets out of the public descriptor and avoids following redirects", async () => {
  const adapter = connection(
    { ...env, RECALLMINT_KEY: "fixture", RECALLMINT_MODERN: "1" },
    async (url, opts) => {
      assert.equal(opts.redirect, "error");
      assert.equal(url.pathname, "/v1/chat/completions");
      assert.equal(opts.headers.Authorization, "Bearer fixture");
      const body = JSON.parse(opts.body);
      assert.equal(body.model, "lab");
      assert.equal(body.max_tokens, undefined);
      assert.equal(body.response_format.type, "json_object");
      return Response.json({ choices: [{ message: { content: "text" } }] });
    },
  );
  assert.equal(await adapter.infer([]), "text");
  assert.doesNotMatch(JSON.stringify(adapter.info), /fixture/);
});
test("rejects empty adapters, invalid payloads, model failures and oversized replies", async () => {
  await assert.rejects(connection({}).infer([]), /Configure/);
  await assert.rejects(connection(env, async () => Response.json({})).infer([]), /Completions/);
  await assert.rejects(
    connection(env, async () => new Response("do not leak", { status: 503 })).infer([]),
    /HTTP 503/,
  );
  await assert.rejects(
    connection(env, async () => new Response("x".repeat(1510000))).infer([]),
    /too large/,
  );
});
test("local server exposes fixed assets and accepts same-origin app requests only", async () => {
  let calls = 0;
  await withServer(
    async () => {
      calls++;
      return JSON.stringify(reply);
    },
    async (base) => {
      assert.match(await (await fetch(base + "/")).text(), /data-mode="local"/);
      assert.equal((await fetch(base + "/api/model")).status, 403);
      assert.deepEqual(await (await fetch(base + "/api/model", { headers })).json(), info);
      assert.equal((await fetch(base + "/src/server.ts", { headers })).status, 404);
      assert.equal(
        (
          await fetch(base + "/api/model", {
            headers: { ...headers, Origin: "https://foreign.invalid" },
          })
        ).status,
        403,
      );
      const send = (x) =>
        fetch(base + "/api/assist", { method: "POST", headers, body: JSON.stringify(x) });
      assert.equal((await send({})).status, 400);
      assert.equal((await send("z".repeat(230000))).status, 413);
      assert.equal((await send(input)).status, 200);
      assert.equal(calls, 1);
    },
  );
});
test("concurrent inference receives a busy response", async () => {
  let unlock, signal;
  const wait = new Promise((r) => (unlock = r)),
    started = new Promise((r) => (signal = r));
  await withServer(
    async () => {
      signal();
      await wait;
      return JSON.stringify(reply);
    },
    async (base) => {
      const run = () =>
        fetch(base + "/api/assist", { method: "POST", headers, body: JSON.stringify(input) });
      const first = run();
      try {
        await started;
        assert.equal((await run()).status, 429);
      } finally {
        unlock();
      }
      assert.equal((await first).status, 200);
    },
  );
});
