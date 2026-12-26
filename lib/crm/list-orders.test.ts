// Список заказов для доски: Supabase заменён локальным макетом, наружу ничего не уходит.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";

const log: URLSearchParams[] = [];
let total = 0;

const server = http.createServer((req, res) => {
  const { searchParams } = new URL(req.url ?? "/", "http://x");
  log.push(searchParams);
  const from = Number(searchParams.get("offset") ?? 0);
  const count = Math.max(0, Math.min(Number(searchParams.get("limit") ?? 1000), 1000, total - from));
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(Array.from({ length: count }, (_, i) => ({ code: `C${from + i}`, stage: "done" }))));
});

let listOrders: typeof import("./db.ts").listOrders;

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  Object.assign(process.env, { SUPABASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, SUPABASE_SERVICE_ROLE_KEY: "test" });
  ({ listOrders } = await import("./db.ts"));
});
after(() => server.close());

test("без doneDays — все заказы, без срока и без потолка в 500 и 1000 строк", async () => {
  total = 2300;
  log.length = 0;
  const orders = await listOrders({});
  assert.equal(new Set(orders.map((o) => o.code)).size, 2300);
  assert.equal(log.length, 3);
  assert.ok(log.every((q) => !q.has("or") && q.get("deleted_at") === "is.null"));
});

test("с doneDays — завершённые за этот срок и неоплаченные почтовые за любой", async () => {
  total = 1;
  log.length = 0;
  await listOrders({ doneDays: 30 });
  assert.equal(log.length, 1);
  assert.match(
    log[0].get("or") ?? "",
    /^\(stage\.neq\.done,stage_changed_at\.gte\."[^"]+",and\(stage\.eq\.done,money_at\.is\.null,returned_at\.is\.null,method\.in\.\(posta,novapost\)\)\)$/,
  );
});
