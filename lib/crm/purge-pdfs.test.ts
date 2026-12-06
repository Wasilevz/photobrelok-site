// Чистка старых PDF: Supabase заменён локальным макетом, наружу ничего не уходит.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";

const log: { method: string; path: string; query: URLSearchParams; body: unknown }[] = [];
let found: { id: number; pdf_path: string }[] = [];

const server = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    const url = new URL(req.url ?? "/", "http://x");
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null;
    log.push({ method: req.method ?? "", path: url.pathname, query: url.searchParams, body });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(req.method === "GET" ? found : []));
  });
});

let purgeOldPdfs: typeof import("./db.ts").purgeOldPdfs;

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  Object.assign(process.env, { SUPABASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, SUPABASE_SERVICE_ROLE_KEY: "test" });
  ({ purgeOldPdfs } = await import("./db.ts"));
});
after(() => server.close());

test("стирает только старые PDF с копией в группе Telegram: сначала файлы, потом пути", async () => {
  found = [{ id: 1, pdf_path: "AAA.pdf" }, { id: 2, pdf_path: "BBB-2.pdf" }];
  log.length = 0;
  assert.equal(await purgeOldPdfs(7), 2);

  const [lookup, remove, unlink] = log;
  assert.equal(lookup.method, "GET");
  assert.equal(lookup.query.get("pdf_path"), "not.is.null");
  assert.equal(lookup.query.get("tg_message_id"), "not.is.null");
  assert.equal(lookup.query.get("tg_chat_id"), "lte.-1000000000000");
  const cutoff = Date.parse(lookup.query.get("created_at")!.replace(/^lt\./, ""));
  assert.ok(Math.abs(cutoff - (Date.now() - 7 * 86_400_000)) < 60_000, "граница — ровно неделя назад");

  assert.equal(remove.method, "DELETE");
  assert.match(remove.path, /\/storage\/v1\/object\/order-pdfs$/);
  assert.deepEqual(remove.body, { prefixes: ["AAA.pdf", "BBB-2.pdf"] });

  assert.equal(unlink.method, "PATCH");
  assert.equal(unlink.query.get("id"), "in.(1,2)");
  assert.deepEqual(unlink.body, { pdf_path: null });
});

test("нечего чистить — хранилище не трогаем", async () => {
  found = [];
  log.length = 0;
  assert.equal(await purgeOldPdfs(7), 0);
  assert.equal(log.length, 1);
});
