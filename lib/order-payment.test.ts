import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDeliveryText } from "./order-fields.ts";
import { buildOrderCaption, withUpsell, withoutUpsell } from "./telegram-orders.ts";
import { buildCrmCaption } from "./crm/caption.ts";
import { type CrmOrder, orderToRow, paymentFlags, postPayment, prepayAmount, rowToOrder } from "./crm/model.ts";

const nova = { city: "Бельцы", branch: "25" };
const caption = (pay: "card" | "mail") =>
  buildOrderCaption({
    orderId: "ABC234", name: "Анна", phone: "+373 69 123 456", deliveryBlock: buildDeliveryText("novapost", nova),
    wantedDate: "2026-12-31", shipBy: "2026-12-29", payment: { pay, amount: 310 },
  });
const LINE = "💳 Оплата: на карту по MIA, 310 лей. Отправить реквизиты";
const count = (s: string) => s.split("\n").filter((l) => l.startsWith("💳")).length;

test("выбор оплаты виден в подписи сразу под номером заказа", () => {
  assert.equal(caption("card").split("\n")[1], LINE);
  assert.ok(caption("mail").includes("💳 Оплата: на почте"));
});
test("второй брелок добавляет 150 лей к переводу, отказ возвращает сумму", () => {
  const two = withUpsell(caption("card"));
  assert.ok(two.includes("460 лей. Отправить реквизиты"));
  assert.ok(two.includes("Стоимость: 400 лей плюс доставка"));
  assert.equal(withoutUpsell(two), caption("card"));
});
test("CRM: выбор хранится в метках и пересобирается в подписи", () => {
  const order = (p: Partial<CrmOrder>) =>
    rowToOrder({
      ...orderToRow({ code: "ABC234", stage: "new", name: "Анна", phone: "+373 69 123 456", method: "novapost", ...nova, qty: 1, tgCaption: caption("card"), flags: paymentFlags("card") }),
      ...orderToRow(p),
    });
  assert.equal(postPayment(order({})), "card");
  assert.equal(prepayAmount(order({})), 310);
  assert.equal(prepayAmount(order({ method: "posta" })), 280);
  assert.equal(count(buildCrmCaption(order({}))), 1);
  assert.ok(buildCrmCaption(order({})).includes(LINE));
  assert.ok(buildCrmCaption(order({ qty: 2 })).includes("460 лей. Отправить"));
  // Оплатил — остаётся только «ОПЛАЧЕН»; сменили на самовывоз — строки нет
  const paid = buildCrmCaption(order({ paid: true }));
  assert.equal(count(paid), 1);
  assert.ok(paid.includes("💳 ОПЛАЧЕН"));
  assert.equal(count(buildCrmCaption(order({ method: "pickup" }))), 0);
  assert.equal(postPayment(order({ flags: [] })), null);
});

test("второй брелок: в сумме учтена срочность", () => {
  const plain = "🆕 Заказ #ABC234\n👤 Анна\n🚚 Самовывоз";
  assert.match(withUpsell(plain), /Стоимость: 400 лей плюс доставка/);
  const urgent = plain.replace("👤", "⚡ СРОЧНО +100 лей · за 24 часа\n👤");
  assert.match(withUpsell(urgent), /Стоимость: 500 лей со срочностью, плюс доставка/);
  assert.equal(withoutUpsell(withUpsell(urgent)), urgent);
});
