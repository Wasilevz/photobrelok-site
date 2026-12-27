import { test } from "node:test";
import assert from "node:assert/strict";
import {
  type CrmOrder,
  applyPatch,
  boardColumnOf,
  daysSince,
  dropPatch,
  sortUnpaid,
  columnLabel,
  columnOf,
  nextStage,
  orderBoxes,
  orderCost,
  amountDue,
  mergeOrders,
  moneyState,
  orderPrice,
  orderToRow,
  prevStage,
  rowToOrder,
  sortDone,
  sortOrders,
  trackFilledAt,
  stageLabel,
  stageOfColumn,
  toFields,
} from "./model.ts";

const now = new Date("2026-11-16T10:00:00Z"); // пн, 12:00 Кишинёв

function order(p: Partial<CrmOrder> = {}): CrmOrder {
  return {
    code: "ABC234", createdAt: "2026-11-15T10:00:00Z", stage: "new", stageChangedAt: "2026-11-15T10:00:00Z",
    name: "Мария", phone: "+373 60 024 571", wantedDate: null, urgent: false, method: "pickup",
    postalCode: null, city: null, district: null, street: null, branch: null, address: null,
    qty: 1, price: null, lang: "ru", source: null, pdfPath: null, tgChatId: null, tgMessageId: null, tgCaption: null,
    flags: [], commentsCount: 0, boxes: null, extraCost: null, paid: false, deletedAt: null, tgThreadId: null, moneyAt: null, returnedAt: null, track: null, trackAt: null, ...p,
  };
}

test("labels and columns", () => {
  assert.equal(stageLabel("ready", "posta"), "📦 Готов к отправке");
  assert.equal(stageLabel("ready", "novapost"), "📦 Готов к отправке");
  assert.equal(stageLabel("ready", "pickup"), "🏪 Готов к выдаче");
  assert.equal(columnOf({ stage: "ready", method: "taxi" }), "pickup");
  assert.equal(columnOf({ stage: "ready", method: "later" }), "pickup");
  assert.equal(columnOf({ stage: "production", method: "posta" }), "production");
  assert.equal(stageOfColumn("ship"), "ready");
  assert.equal(columnLabel("new"), "🆕 Новые");
  assert.equal(columnLabel("done"), "✅ Завершён");
  assert.equal(nextStage("production"), "ready");
  assert.equal(nextStage("done"), null);
  assert.equal(prevStage("new"), null);
});
test("price", () => {
  assert.equal(orderPrice({ qty: 1, urgent: false, price: null }), 250);
  assert.equal(orderPrice({ qty: 3, urgent: true, price: null }), 650);
  assert.equal(orderPrice({ qty: 3, urgent: false, price: 600 }), 600);
});
test("sort: urgent, then nearest date, no date last, then oldest first", () => {
  const list = [
    order({ code: "NODATE", createdAt: "2026-11-10T00:00:00Z" }),
    order({ code: "LATER2", wantedDate: "2026-11-20" }),
    order({ code: "SOON22", wantedDate: "2026-11-17" }),
    order({ code: "URGENT", urgent: true, wantedDate: "2026-11-16" }),
    order({ code: "NODAT2", createdAt: "2026-11-12T00:00:00Z" }),
  ];
  assert.deepEqual(sortOrders(list).map((o) => o.code), ["URGENT", "SOON22", "LATER2", "NODATE", "NODAT2"]);
});
test("done: last completed first", () => {
  const list = [
    order({ code: "OLDEST", stage: "done", urgent: true, stageChangedAt: "2026-10-01T00:00:00+00:00" }),
    order({ code: "NEWEST", stage: "done", stageChangedAt: "2026-11-15T00:00:00.123Z" }),
    order({ code: "MIDDLE", stage: "done", stageChangedAt: "2026-11-01T00:00:00+00:00" }),
  ];
  assert.deepEqual(sortDone(list).map((o) => o.code), ["NEWEST", "MIDDLE", "OLDEST"]);
});
test("poll keeps older completed orders, but not the ones that changed or left", () => {
  const since = Date.parse("2026-11-01T00:00:00Z");
  const old = { stage: "done", stageChangedAt: "2026-10-01T00:00:00Z" } as const;
  const loaded = [
    order({ code: "OLDDON", ...old }),
    order({ code: "REOPEN", ...old }),
    order({ code: "GONE22", stage: "new" }), // удалён другим менеджером
    order({ code: "RECENT", stage: "done", stageChangedAt: "2026-11-10T00:00:00Z" }), // тоже удалён
  ];
  const fresh = [order({ code: "REOPEN", stage: "production", stageChangedAt: "2026-11-16T00:00:00Z" })];
  const merged = mergeOrders(loaded, fresh, since);
  assert.deepEqual(merged.map((o) => [o.code, o.stage]), [["REOPEN", "production"], ["OLDDON", "done"]]);
});
test("patch touches only given fields and lists changes", () => {
  const r = applyPatch(order(), { phone: "069708505" }, now);
  assert.ok(r.ok);
  assert.equal(r.next.phone, "+373 69 708 505");
  assert.equal(r.next.name, "Мария");
  assert.deepEqual(r.changed, ["phone"]);
});
test("patch errors", () => {
  const err = (p: Parameters<typeof applyPatch>[1], base = order()) => (applyPatch(base, p, now) as { error: string }).error;
  assert.equal(err({ phone: "123" }), "Проверьте номер телефона");
  assert.equal(err({ method: "posta" }), "Для почты нужны: индекс, город, район");
  assert.equal(err({ method: "novapost" }), "Для Nova Poshta нужен номер отделения");
  assert.equal(err({ method: "taxi" }), "Для такси нужен адрес");
  assert.equal(err({ urgent: true, method: "posta", postalCode: "2001", city: "Кишинёв", district: "Кишинёв" }), "Срочно — только самовывоз, курьер или такси");
  assert.equal(err({ qty: 0 }), "Количество — от 1 до 20");
  assert.equal(err({ qty: 21 }), "Количество — от 1 до 20");
  assert.equal(err({ name: "  " }), "Имя не может быть пустым");
  assert.equal(err({ wantedDate: "16.11" }), "Неверная дата");
  assert.equal(err({ price: -5 }), "Цена не может быть отрицательной");
});
test("patch warns on early date but saves", () => {
  const r = applyPatch(order({ method: "posta", postalCode: "2001", city: "Кишинёв", district: "Кишинёв" }), { wantedDate: "2026-11-16" }, now);
  assert.ok(r.ok);
  assert.equal(r.next.wantedDate, "2026-11-16");
  assert.deepEqual(r.warnings, ["Дата раньше ближайшей для почты"]);
});
test("method change clears other method fields and moves ready order between columns", () => {
  const base = order({ stage: "ready", method: "taxi", address: "Колумна 5" });
  const r = applyPatch(base, { method: "posta", postalCode: "3300", city: "Тирасполь", district: "Тирасполь" }, now);
  assert.ok(r.ok);
  assert.equal(r.next.address, null);
  assert.equal(r.next.stage, "ready");
  assert.equal(columnOf(r.next), "ship");
  assert.deepEqual(r.changed.sort(), ["address", "city", "district", "method", "postalCode"]);
});
test("stage change", () => {
  const r = applyPatch(order(), { stage: "production" }, now);
  assert.ok(r.ok);
  assert.deepEqual(r.changed, ["stage"]);
  assert.equal((applyPatch(order(), { stage: "lost" as never }, now) as { error: string }).error, "Неизвестная стадия");
});
test("toFields", () => {
  const f = toFields(order({ method: "posta", postalCode: "3300", city: "Тирасполь", district: "Тирасполь", wantedDate: "2026-11-21" }));
  assert.equal(f.postalCode, "3300");
  assert.equal(f.wantedDate, "2026-11-21");
  assert.equal(f.address, undefined);
});
test("row mapping round-trips", () => {
  const o = order({ wantedDate: "2026-11-21", tgChatId: -1004393765609, flags: ["imported"] });
  const row: Record<string, unknown> = { ...orderToRow(o), comments_count: 0 };
  assert.equal(row.wanted_date, "2026-11-21");
  assert.equal(row.tg_chat_id, -1004393765609);
  assert.deepEqual(rowToOrder(row), o);
});

test("orderBoxes: 1 → 1, 2 одинаковых → 1, 3+ → каждому; ручное число важнее", () => {
  assert.deepEqual(orderBoxes(order({ qty: 1 })), { count: 1, auto: true });
  assert.deepEqual(orderBoxes(order({ qty: 2 })), { count: 1, auto: true });
  assert.deepEqual(orderBoxes(order({ qty: 3 })), { count: 3, auto: true });
  assert.deepEqual(orderBoxes(order({ qty: 2, boxes: 2 })), { count: 2, auto: false }); // 2 разных брелка
  assert.deepEqual(orderBoxes(order({ qty: 3, boxes: 0 })), { count: 0, auto: false });
});

test("orderCost: брелки + коробки + доп. расходы", () => {
  const costs = { keychain: 60, box: 20 };
  assert.equal(orderCost(order({ qty: 1 }), costs), 60 + 20);
  assert.equal(orderCost(order({ qty: 2 }), costs), 120 + 20);
  assert.equal(orderCost(order({ qty: 3, extraCost: 40 }), costs), 180 + 60 + 40);
});

test("applyPatch: коробки и доп. расходы", () => {
  const r = applyPatch(order({ qty: 2 }), { boxes: 2, extraCost: 25 }, now);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.next.boxes, 2);
    assert.equal(r.next.extraCost, 25);
    assert.deepEqual(r.changed.sort(), ["boxes", "extraCost"]);
  }
  const back = applyPatch(order({ boxes: 2 }), { boxes: null }, now);
  assert.ok(back.ok && back.next.boxes === null);
  assert.equal(applyPatch(order(), { boxes: -1 }, now).ok, false);
  assert.equal(applyPatch(order(), { extraCost: 1.5 }, now).ok, false);
});

test("rowToOrder/orderToRow: новые поля", () => {
  const o = rowToOrder({ code: "X", boxes: 2, extra_cost: 10 });
  assert.equal(o.boxes, 2);
  assert.equal(o.extraCost, 10);
  assert.deepEqual(orderToRow({ boxes: 1, extraCost: null }), { boxes: 1, extra_cost: null });
});

test("applyPatch/rowToOrder: оплачен", () => {
  const r = applyPatch(order(), { paid: true }, now);
  assert.ok(r.ok && r.next.paid === true && r.changed.includes("paid"));
  assert.equal(rowToOrder({ code: "X", paid: true }).paid, true);
  assert.equal(rowToOrder({ code: "X" }).paid, false);
  assert.deepEqual(orderToRow({ paid: true }), { paid: true });
});

test("amountDue: почтой Молдовы +30 лей за доставку, остальные — цена заказа", () => {
  assert.equal(amountDue(order({ method: "posta", qty: 2 })), 430);
  assert.equal(amountDue(order({ method: "posta", qty: 1 })), 280);
  assert.equal(amountDue(order({ method: "posta", price: 500 })), 530);
  assert.equal(amountDue(order({ method: "pickup", qty: 2 })), 400);
  assert.equal(amountDue(order({ method: "novapost" })), 250);
});

test("rowToOrder/orderToRow: удалён из CRM", () => {
  assert.equal(rowToOrder({ code: "X" }).deletedAt, null);
  assert.equal(rowToOrder({ code: "X", deleted_at: "2026-11-16T10:00:00Z" }).deletedAt, "2026-11-16T10:00:00Z");
  assert.deepEqual(orderToRow({ deletedAt: "2026-11-16T10:00:00Z" }), { deleted_at: "2026-11-16T10:00:00Z" });
});

const later = new Date("2026-11-17T10:00:00Z");

test("деньги: самовывоз/такси — получены при выдаче (завершён)", () => {
  const r = applyPatch(order({ stage: "ready", method: "pickup" }), { stage: "done" }, later);
  assert.ok(r.ok && r.next.moneyAt === later.toISOString() && moneyState(r.next) === "received");
  assert.ok(r.ok && r.changed.includes("moneyAt"));
});

test("деньги: почта — после «Отправлен» ждём деньги; потом «получены» или «возврат»", () => {
  const post = { method: "posta" as const, postalCode: "MD-2001", city: "C", district: "C" };
  const sent = applyPatch(order({ stage: "ready", ...post }), { stage: "done" }, later);
  assert.ok(sent.ok && sent.next.moneyAt === null && moneyState(sent.next) === "pending");
  if (!sent.ok) return;
  const got = applyPatch(sent.next, { money: "received" }, later);
  assert.ok(got.ok && got.next.moneyAt === later.toISOString() && moneyState(got.next) === "received");
  const back = applyPatch(sent.next, { money: "returned" }, later);
  assert.ok(back.ok && back.next.returnedAt === later.toISOString() && back.next.moneyAt === null && moneyState(back.next) === "returned");
  assert.equal(applyPatch(order({ stage: "done", method: "pickup" }), { money: "returned" }, later).ok, false); // возврат — только почта
});

test("деньги: предоплата на карту — получены сразу; вернули заказ из «Завершён» — снова не оплачен", () => {
  const paid = applyPatch(order(), { paid: true }, later);
  assert.ok(paid.ok && paid.next.moneyAt === later.toISOString());
  const reopened = applyPatch(order({ stage: "done", moneyAt: "2026-11-16T10:00:00Z" }), { stage: "production" }, later);
  assert.ok(reopened.ok && reopened.next.moneyAt === null);
  const reopenedPaid = applyPatch(order({ stage: "done", paid: true, moneyAt: "2026-11-16T10:00:00Z" }), { stage: "production" }, later);
  assert.ok(reopenedPaid.ok && reopenedPaid.next.moneyAt === "2026-11-16T10:00:00Z"); // предоплата остаётся
  assert.equal(moneyState(order({ stage: "production" })), "none");
});

test("трек-код: только для почты, без пробелов, заглавными; смена способа на самовывоз стирает трек", () => {
  const post = order({ method: "posta", postalCode: "2001", city: "Кишинёв", district: "Центр" });
  const r = applyPatch(post, { track: "  rr 123 456 789 md " }, now);
  assert.ok(r.ok);
  assert.equal(r.next.track, "RR123456789MD");
  assert.deepEqual(r.changed, ["track"]);
  const np = applyPatch(order({ method: "novapost", branch: "12" }), { track: "2045 0012 3456 78" }, now);
  assert.ok(np.ok && np.next.track === "20450012345678");
  const cleared = applyPatch(post, { track: "" }, now);
  assert.ok(cleared.ok && cleared.next.track === null);
  const pickup = applyPatch(order(), { track: "RR1MD" }, now);
  assert.ok(!pickup.ok && pickup.error === "Трек-код — только для отправки почтой");
  const moved = applyPatch({ ...post, track: "RR123456789MD" }, { method: "pickup" }, now);
  assert.ok(moved.ok && moved.next.track === null);
  const bad = applyPatch(post, { track: "RR-123/<b>" }, now);
  assert.ok(!bad.ok && bad.error === "Трек-код — латинские буквы и цифры");
  assert.equal(orderToRow({ track: "RR1MD" }).track, "RR1MD");
  assert.equal(rowToOrder({ code: "X", track: "RR1MD" }).track, "RR1MD");
});
test("Nova Poshta: city is required with the branch and is stored", () => {
  const noCity = applyPatch(order(), { method: "novapost", branch: "1" }, now);
  assert.equal(noCity.ok ? "" : noCity.error, "Для Nova Poshta нужен город");
  const r = applyPatch(order(), { method: "novapost", city: "Бельцы", branch: "1" }, now);
  assert.ok(r.ok);
  assert.equal(r.next.city, "Бельцы");
  assert.equal(toFields(r.next).city, "Бельцы");
});
test("Nova Poshta: old order without city can still get a new date", () => {
  const old = order({ method: "novapost", branch: "1" });
  assert.ok(applyPatch(old, { wantedDate: "2026-11-27", urgent: false }, now).ok);
});
test("switching from post to Nova Poshta drops index, district and street", () => {
  const post = order({ method: "posta", postalCode: "3100", city: "Бельцы", district: "Бельцы", street: "Мира 1" });
  const r = applyPatch(post, { method: "novapost", city: "Бельцы", branch: "1" }, now);
  assert.ok(r.ok);
  assert.deepEqual([r.next.postalCode, r.next.city, r.next.district, r.next.street], [null, "Бельцы", null, null]);
});

test("доска: графа «Отправлен, ждём деньги» — только почта без оплаты и без возврата", () => {
  const sent = { stage: "done" as const, method: "posta" as const };
  assert.equal(boardColumnOf(order(sent)), "unpaid");
  assert.equal(boardColumnOf(order({ ...sent, method: "novapost" })), "unpaid");
  assert.equal(columnOf(order(sent)), "done"); // стадия и тема Telegram не меняются
  assert.equal(boardColumnOf(order({ ...sent, moneyAt: "2026-11-16T10:00:00Z" })), "done");
  assert.equal(boardColumnOf(order({ ...sent, returnedAt: "2026-11-16T10:00:00Z" })), "done");
  assert.equal(boardColumnOf(order({ stage: "ready", method: "posta" })), "ship");
  assert.equal(boardColumnOf(order({ stage: "done", method: "pickup" })), "done");
});

test("доска: перетаскивание в «ждём деньги» и из неё", () => {
  assert.deepEqual(dropPatch(order({ stage: "ready", method: "posta" }), "unpaid"), { ok: true, patch: { stage: "done" } });
  assert.deepEqual(dropPatch(order({ stage: "done", method: "posta" }), "done"), { ok: true, patch: { money: "received" } });
  assert.deepEqual(dropPatch(order({ stage: "done", method: "posta" }), "production"), { ok: true, patch: { stage: "production" } });
  assert.equal(dropPatch(order({ stage: "ready", method: "pickup" }), "unpaid").ok, false); // иначе самовывоз стал бы оплаченным
  assert.equal(dropPatch(order({ stage: "done", method: "posta", moneyAt: "2026-11-16T10:00:00Z" }), "unpaid").ok, false);
});

test("ждём деньги: дни по календарю Кишинёва, дольше всех — сверху", () => {
  assert.equal(daysSince("2026-11-15T22:30:00Z", now), 0); // 00:30 16-го в Кишинёве
  assert.equal(daysSince("2026-11-06T10:00:00Z", now), 10);
  const list = [
    order({ code: "NOTRAK", stageChangedAt: "2026-10-01T10:00:00Z" }),
    order({ code: "NEW222", track: "A111", trackAt: "2026-11-14T10:00:00Z", stageChangedAt: "2026-10-01T10:00:00Z" }),
    order({ code: "OLD222", track: "B111", trackAt: "2026-11-01T10:00:00Z" }),
  ];
  assert.deepEqual(sortUnpaid(list).map((o) => o.code), ["OLD222", "NEW222", "NOTRAK"]);
});

test("дата отправки — когда вписали трек-код; исправление опечатки её не сдвигает", () => {
  const at = (d: number) => `2026-11-0${d}T10:00:00+00:00`;
  const h = (d: number, track: unknown) => ({ action: "field", details: { track }, created_at: at(d) });
  assert.equal(trackFilledAt([h(5, ["AAAA1", "AAAA2"]), h(3, [null, "AAAA1"])]), at(3));
  assert.equal(trackFilledAt([h(3, [null, "AAAA1"]), h(4, ["AAAA1", null]), h(6, [null, "BBBB1"])]), at(6));
  assert.equal(trackFilledAt([{ action: "field", details: { price: [null, 300] }, created_at: at(1) }]), null);

  const post = { stage: "done" as const, method: "posta" as const };
  const filled = applyPatch(order(post), { track: "rr1234" }, now);
  assert.ok(filled.ok && filled.next.trackAt === now.toISOString());
  const fixed = applyPatch(order({ ...post, track: "RR1", trackAt: at(3) }), { track: "RR1235" }, now);
  assert.ok(fixed.ok && fixed.next.trackAt === at(3));
  const cleared = applyPatch(order({ ...post, track: "RR1", trackAt: at(3) }), { track: "" }, now);
  assert.ok(cleared.ok && cleared.next.trackAt === null);

  const row = { ...orderToRow(order({ ...post, track: "RR1" })), crm_history: [h(3, [null, "RR1"])] };
  assert.equal(rowToOrder(row).trackAt, at(3));
});

test("курьер: в базе — taxi с меткой, в CRM — отдельный способ; +100 лей к сумме", () => {
  const o = order({ method: "courier", address: "Колумна 5", flags: ["honeypot"] });
  const row = orderToRow(o);
  assert.equal(row.method, "taxi");
  assert.deepEqual(row.flags, ["honeypot", "courier"]);
  const back = rowToOrder(row);
  assert.equal(back.method, "courier");
  assert.deepEqual(back.flags, ["honeypot"]);
  assert.equal(rowToOrder({ code: "X", method: "taxi", flags: [] }).method, "taxi");
  assert.equal(amountDue(o), 350);
  assert.equal(columnOf({ stage: "ready", method: "courier" }), "pickup");
  const toTaxi = applyPatch(o, { method: "taxi" }, now);
  assert.ok(toTaxi.ok && toTaxi.next.address === "Колумна 5");
  assert.equal((applyPatch(order(), { method: "courier" }, now) as { error: string }).error, "Для курьера нужен адрес");
});
