import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_HANDOFF, parseHandoff, thanksTotal } from "./thanks-handoff.ts";

test("сумма: один 250, два 400, срочность прибавляется один раз", () => {
  assert.equal(thanksTotal(1, false), 250);
  assert.equal(thanksTotal(2, false), 400);
  assert.equal(thanksTotal(1, true), 350);
  assert.equal(thanksTotal(2, true), 500);
});

test("испорченные или пустые данные не ломают страницу", () => {
  for (const raw of [null, "", "{", "null", "[]", '"x"']) assert.deepEqual(parseHandoff(raw), EMPTY_HANDOFF);
});

test("берём только встроенные картинки", () => {
  const v = parseHandoff(JSON.stringify({ photos: ["data:image/jpeg;base64,AA", "https://evil.example/a.jpg", 5], urgent: true, pickup: "да" }));
  assert.deepEqual(v, { photos: ["data:image/jpeg;base64,AA"], urgent: true, pickup: false, second: false });
});
