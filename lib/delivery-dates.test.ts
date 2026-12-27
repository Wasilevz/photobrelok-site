import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  chisinauToday,
  earliestDate,
  formatDay,
  longDay,
  parseManagerDate,
  shipBy,
  urgentOpen,
  weekdayIndex,
  validateWanted,
  readOrderDate,
} from "./delivery-dates.ts";

const at = (iso: string) => new Date(iso); // UTC

test("chisinau today differs from UTC late evening", () =>
  assert.equal(chisinauToday(at("2026-11-15T22:30:00Z")), "2026-11-16")); // 00:30 Кишинёв
test("самовывоз: заказ 17.11 — получить не раньше 19.11", () => {
  assert.equal(earliestDate("pickup", at("2026-11-17T10:00:00Z")), "2026-11-19");
  assert.equal(earliestDate("pickup", at("2026-11-17T21:30:00Z")), "2026-11-19"); // 23:30 17.11 по Кишинёву — ещё 17.11
  assert.equal(earliestDate("pickup", at("2026-11-17T22:30:00Z")), "2026-11-20"); // 00:30 18.11 по Кишинёву
  assert.equal(validateWanted({ method: "pickup", wantedDate: "2026-11-18", urgent: false, now: at("2026-11-17T10:00:00Z") }), "too_early");
  assert.equal(validateWanted({ method: "pickup", wantedDate: "2026-11-19", urgent: false, now: at("2026-11-17T10:00:00Z") }), null);
});
test("почта: Poșta Moldovei — через 5 дней, Nova Poshta — через 4, выходные считаются", () => {
  assert.equal(earliestDate("posta", at("2026-11-20T10:00:00Z")), "2026-11-25");
  assert.equal(earliestDate("novapost", at("2026-11-20T10:00:00Z")), "2026-11-24");
  assert.equal(earliestDate("courier", at("2026-11-20T10:00:00Z")), "2026-11-22");
  assert.equal(validateWanted({ method: "novapost", wantedDate: "2026-11-23", urgent: false, now: at("2026-11-20T10:00:00Z") }), "too_early");
  assert.equal(validateWanted({ method: "novapost", wantedDate: "2026-11-24", urgent: false, now: at("2026-11-20T10:00:00Z") }), null);
});
test("отправить до: за 3 дня для Poșta Moldovei, за 2 для Nova Poshta", () => {
  assert.equal(shipBy("posta", "2026-11-25"), "2026-11-22");
  assert.equal(shipBy("novapost", "2026-11-24"), "2026-11-22");
  assert.equal(shipBy("pickup", "2026-11-24"), undefined);
});
test("дата словами", () => {
  assert.equal(longDay("2026-12-31", "ru"), "31 декабря, четверг");
  assert.equal(longDay("2027-01-01", "ro"), "1 ianuarie, vineri");
  assert.equal(weekdayIndex("2026-12-28"), 0);
  assert.equal(weekdayIndex("2026-12-27"), 6);
});
test("переход на летнее время не сдвигает даты", () => {
  assert.equal(earliestDate("pickup", at("2026-03-28T22:30:00Z")), "2026-03-31"); // 00:30 29.03 по Кишинёву
  assert.equal(addDays("2026-10-24", 1), "2026-10-25");
});
test("urgent closes at 18:00, server grace until 18:30", () => {
  const t = at("2026-11-15T16:10:00Z"); // 18:10 Кишинёв (UTC+2)
  assert.equal(urgentOpen(t), false);
  assert.equal(urgentOpen(t, 30), true);
  assert.equal(urgentOpen(at("2026-11-15T15:59:00Z")), true);
});
test("validateWanted", () => {
  const now = at("2026-11-15T10:00:00Z");
  assert.equal(validateWanted({ method: "pickup", wantedDate: "2026-11-16", urgent: true, now }), null);
  assert.equal(validateWanted({ method: "pickup", wantedDate: "2026-11-15", urgent: true, now }), "urgent_date"); // в тот же день не делаем
  assert.equal(validateWanted({ method: "pickup", wantedDate: "2026-11-15", urgent: false, now }), "too_early");
  assert.equal(validateWanted({ method: "posta", wantedDate: "2026-11-15", urgent: true, now }), "urgent_post");
  assert.equal(validateWanted({ method: "posta", wantedDate: "2026-11-19", urgent: false, now }), "too_early");
  assert.equal(validateWanted({ method: "posta", wantedDate: "2026-11-20", urgent: false, now }), null);
  assert.equal(validateWanted({ method: "pickup", wantedDate: "2026-11-17", urgent: true, now }), "urgent_date");
  assert.equal(validateWanted({ method: "pickup", wantedDate: "2027-03-01", urgent: false, now }), "too_far");
  assert.equal(validateWanted({ method: "pickup", wantedDate: "16.11", urgent: false, now }), "format");
  assert.equal(validateWanted({ method: "taxi", wantedDate: "2026-11-16", urgent: true, now: at("2026-11-15T16:40:00Z"), graceMinutes: 30 }), "urgent_late");
});
test("parseManagerDate picks nearest future year", () => {
  const now = at("2026-12-28T10:00:00Z");
  assert.equal(parseManagerDate("03.01", now), "2027-01-03");
  assert.equal(parseManagerDate("30.12", now), "2026-12-30");
  assert.equal(parseManagerDate("21/1", now), "2027-01-21");
  assert.equal(parseManagerDate("21.11.2026", now), "2026-11-21");
  assert.equal(parseManagerDate("31.02", now), null);
  assert.equal(parseManagerDate("завтра", now), null);
});
test("formatDay", () => {
  assert.equal(formatDay("2026-11-21", "ru"), "сб 21.11");
  assert.equal(formatDay("2026-11-21", "ro"), "sâm 21.11");
});

test("readOrderDate: old cached form without date is still accepted", () => {
  const now = at("2026-11-15T10:00:00Z");
  assert.deepEqual(readOrderDate({ method: "pickup", wantedDate: undefined, urgent: undefined, now }), { ok: true, urgent: false });
  assert.deepEqual(readOrderDate({ method: "posta", wantedDate: "2026-11-21", urgent: false, now }), { ok: true, urgent: false, wantedDate: "2026-11-21" });
  assert.deepEqual(readOrderDate({ method: "pickup", wantedDate: "", urgent: false, now }), { ok: false, problem: "format" });
  assert.deepEqual(readOrderDate({ method: "pickup", wantedDate: undefined, urgent: true, now }), { ok: false, problem: "format" });
  assert.deepEqual(readOrderDate({ method: "taxi", wantedDate: "2026-11-15", urgent: false, now }), { ok: false, problem: "taxi_not_urgent" });
});
