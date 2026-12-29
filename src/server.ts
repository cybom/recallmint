/** Optional local inference. The static site never sends a model request. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { buildMessages, acceptAnswer } from "./model.ts";

export class Problem extends Error {}
export type Inference = (
  messages: { role: string; content: string }[],
  signal?: AbortSignal,
) => Promise<string>;
const assets: Record<string, string> = {
  "/": "text/html",
  "/index.html": "text/html",
  "/app.js": "text/javascript",
  "/app.css": "text/css",
  "/assets.txt": "text/plain",
  "/icon.svg": "image/svg+xml",
  "/sw.js": "text/javascript",
  "/manifest.webmanifest": "application/manifest+json",
};
export function connection(env: NodeJS.ProcessEnv = process.env, send: typeof fetch = fetch) {
  const model = env.RECALLMINT_MODEL?.trim() || "";
  const url = new URL(env.RECALLMINT_BASE_URL || "http://127.0.0.1:11434/v1");
  const remote = !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !["http:", "https:"].includes(url.protocol) ||
    (remote && (env.RECALLMINT_ALLOW_REMOTE !== "1" || url.protocol !== "https:"))
  )
    throw new Problem("Remote providers require explicit opt-in and HTTPS.");
  url.pathname = url.pathname.replace(/\/+$/, "") + "/chat/completions";
  const infer: Inference = async (messages, signal) => {
    if (!model) throw new Problem("Configure RECALLMINT_MODEL on the local server first.");
    const timeout = AbortSignal.timeout(120000);
    const body = {
      model,
      messages,
      stream: false,
      ...(env.RECALLMINT_MODERN === "1"
        ? { max_completion_tokens: 1800 }
        : { max_tokens: 1800, temperature: 0 }),
      ...(env.RECALLMINT_JSON === "0" ? {} : { response_format: { type: "json_object" } }),
    };
    const controller = signal ? AbortSignal.any([timeout, signal]) : timeout;
    const response = await send(url, {
      method: "POST",
      redirect: "error",
      signal: controller,
      headers: {
        "Content-Type": "application/json",
        ...(env.RECALLMINT_KEY ? { Authorization: "Bearer " + env.RECALLMINT_KEY } : {}),
      },
      body: JSON.stringify(body),
    }).catch(() => {
      throw new Problem(timeout.aborted ? "Model request timed out." : "Model connection failed.");
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel().catch(() => {});
      throw new Problem(
        "Model returned HTTP " + response.status + ". Check the model name and JSON mode.",
      );
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let text = "",
      bytes = 0;
    try {
      for (;;) {
        const x = await reader.read();
        if (x.done) break;
        bytes += x.value.byteLength;
        if (bytes > 1500000) throw new Problem("Model response too large.");
        text += decoder.decode(x.value, { stream: true });
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    let output;
    try {
      output = JSON.parse(text + decoder.decode())?.choices?.[0]?.message?.content;
    } catch {}
    if (typeof output !== "string" || output.length > 120000)
      throw new Problem("Expected a Chat Completions text response.");
    return output;
  };
  return { infer, info: { model, remote, hostname: model ? url.hostname : "" } };
}

export function createLocalServer(adapter = connection()) {
  let busy = false;
  return createServer({ requestTimeout: 30000, maxHeaderSize: 16384 }, async (req, res) => {
    const host = req.headers.host,
      port = req.socket.localPort;
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "no-store");
    const reply = (status: number, value: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(value));
    };
    if (
      !host ||
      !["localhost:" + port, "127.0.0.1:" + port].includes(host) ||
      (req.headers.origin != null && req.headers.origin !== "http://" + host) ||
      (req.headers["sec-fetch-site"] &&
        !["same-origin", "none"].includes(String(req.headers["sec-fetch-site"])))
    ) {
      reply(403, { error: "This service accepts local same-origin requests only." });
      return;
    }
    try {
      const path = new URL(req.url ?? "/", "http://" + host).pathname;
      if (req.method === "GET" && Object.hasOwn(assets, path)) {
        const name = path === "/" ? "index.html" : path.slice(1);
        const data = await readFile(new URL("../docs/" + name, import.meta.url), "utf8");
        res.writeHead(200, { "Content-Type": assets[path] + "; charset=utf-8" });
        res.end(name === "index.html" ? data.replace('data-mode="static"', 'data-mode="local"') : data);
        return;
      }
      if (req.headers["x-local-app"] !== "recallmint") {
        reply(403, { error: "Missing app header." });
        return;
      }
      if (req.method === "GET" && path === "/api/model") {
        reply(200, adapter.info);
        return;
      }
      if (req.method === "POST" && path === "/api/assist") {
        if (busy) {
          reply(429, { error: "Another request is running." });
          return;
        }
        if (req.headers["content-type"]?.split(";")[0] !== "application/json") {
          reply(415, { error: "Expected JSON." });
          return;
        }
        let n = 0;
        const chunks: Buffer[] = [];
        for await (const data of req) {
          n += data.length;
          if (n > 220000) {
            reply(413, { error: "Use a smaller selection." });
            return;
          }
          chunks.push(data);
        }
        const input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        const messages = buildMessages(input);
        if (busy) {
          reply(429, { error: "Another request is running." });
          return;
        }
        const abort = new AbortController();
        res.on("close", () => {
          if (!res.writableEnded) abort.abort();
        });
        busy = true;
        try {
          const answer = await adapter.infer(messages, abort.signal);
          reply(200, acceptAnswer(input, answer));
        } finally {
          busy = false;
        }
        return;
      }
      reply(404, { error: "Route not found." });
    } catch (e) {
      reply(400, {
        error:
          e instanceof Problem
            ? e.message
            : "Could not process the data. Check the input or model response.",
      });
    }
  });
}
