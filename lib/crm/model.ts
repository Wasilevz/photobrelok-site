// Модель заказа CRM: стадии и колонки доски, цена, сортировка, проверка правок менеджера.
// Чистые функции без сети — их используют API, интерфейс и тесты.

import { type DeliveryMethod, type OrderFields, isCityDelivery } from "../order-fields.ts";
import { earliestDate, isDay, isPostMethod, chisinauToday } from "../delivery-dates.ts";
import { BASE_PRICE, DELIVERY_PRICE, EXTRA_PRICE, type PostPayment, URGENT_PRICE } from "../order-price.ts";
import { formatMdPhone, normalizeMdPhone } from "../phone.ts";

export type Stage = "new" | "production" | "ready" | "done";
export const STAGES: Stage[] = ["new", "production", "ready", "done"];

/** Колонки доски: «Готов» разделён по способу доставки (самовывоз/курьер/такси — выдача, почта — отправка). */
export type Column = "new" | "production" | "pickup" | "ship" | "done";
export const COLUMNS: Column[] = ["new", "production", "pickup", "ship", "done"];

const COLUMN_LABEL: Record<Column, string> = {
  new: "🆕 Новые",
  production: "🛠 В производстве",
  pickup: "🏪 Готов к выдаче",
  ship: "📦 Готов к отправке",
  done: "✅ Завершён",
};

export const METHODS: DeliveryMethod[] = ["pickup", "courier", "posta", "novapost", "taxi", "later"];

export type CrmOrder = {
  code: string;
  createdAt: string;
  stage: Stage;
  stageChangedAt: string;
  name: string;
  phone: string;
  wantedDate: string | null;
  urgent: boolean;
  method: DeliveryMethod;
  postalCode: string | null;
  city: string | null;
  district: string | null;
  street: string | null;
  branch: string | null;
  address: string | null;
  qty: number;
  price: number | null;
  lang: "ru" | "ro";
  source: string | null;
  pdfPath: string | null;
  tgChatId: number | null;
  tgMessageId: number | null;
  tgCaption: string | null;
  /** Тема группы, где сейчас лежит сообщение; null — тема его стадии (старые заказы). */
  tgThreadId: number | null;
  /** Когда деньги реально у нас (предоплата, выдача, деньги с почты). Только такие заказы — в выручке. */
  moneyAt: string | null;
  /** Посылку не забрали — вернулась (убыток). */
  returnedAt: string | null;
  flags: string[];
  commentsCount: number;
  /** Подарочных коробок: null — по правилу (orderBoxes), число — вписано вручную. */
  boxes: number | null;
  /** Прочие расходы по заказу (лей), например другой тип брелка. */
  extraCost: number | null;
  /** Оплачен заранее на карту: при выдаче/отправке деньги не брать, наложенный платёж не оформлять. */
  paid: boolean;
  /** Убран из CRM (тестовый/ошибочный): строка, PDF и сообщение в чате остаются. null — активный. */
  deletedAt: string | null;
  /** Трек-код посылки (Poșta Moldovei / Nova Poshta): по нему узнаём заказ из SMS почты об оплате. */
  track: string | null;
  /** Когда вписали трек-код — это и есть дата отправки. Не колонка: берётся из истории заказа (trackFilledAt). */
  trackAt: string | null;
};

export function columnOf(o: Pick<CrmOrder, "stage" | "method">): Column {
  if (o.stage === "ready") return isPostMethod(o.method) ? "ship" : "pickup";
  return o.stage;
}

export function stageOfColumn(c: Column): Stage {
  return c === "pickup" || c === "ship" ? "ready" : c;
}

export function columnLabel(c: Column): string {
  return COLUMN_LABEL[c];
}

export function stageLabel(stage: Stage, method: DeliveryMethod): string {
  return columnLabel(columnOf({ stage, method }));
}

export function nextStage(s: Stage): Stage | null {
  return STAGES[STAGES.indexOf(s) + 1] ?? null;
}

export function prevStage(s: Stage): Stage | null {
  const i = STAGES.indexOf(s);
  return i > 0 ? STAGES[i - 1] : null;
}

export { BASE_PRICE, EXTRA_PRICE, URGENT_PRICE };

export function orderPrice(o: Pick<CrmOrder, "qty" | "urgent" | "price">): number {
  if (o.price !== null) return o.price;
  return BASE_PRICE + EXTRA_PRICE * (o.qty - 1) + (o.urgent ? URGENT_PRICE : 0);
}

/** Доставка, которую клиент платит нам вместе с заказом. Nova Poshta и такси он оплачивает им самим. */
export function deliveryFee(method: DeliveryMethod): number {
  return method === "posta" || method === "courier" ? DELIVERY_PRICE[method] : 0;
}

/** Сколько платит клиент: цена заказа + доставка почтой Молдовы (30 лей) или нашим курьером (100 лей). */
export function amountDue(o: Pick<CrmOrder, "qty" | "urgent" | "price" | "method">): number {
  return orderPrice(o) + deliveryFee(o.method);
}

// Выбор клиента в форме хранится метками в flags: отдельной колонки в базе нет.
const PAYMENT_FLAG: Record<PostPayment, string> = { card: "pay_card", mail: "pay_mail" };

export function paymentFlags(pay: PostPayment | undefined): string[] {
  return pay ? [PAYMENT_FLAG[pay]] : [];
}

/** Как клиент собирался платить за посылку: null — не почта или заказ до появления выбора в форме. */
export function postPayment(o: Pick<CrmOrder, "method" | "flags">): PostPayment | null {
  if (!isPostMethod(o.method)) return null;
  return o.flags.includes(PAYMENT_FLAG.card) ? "card" : o.flags.includes(PAYMENT_FLAG.mail) ? "mail" : null;
}

/** Сколько клиент переводит нам на карту: цена и любая доставка, включая Nova Poshta. */
export function prepayAmount(o: Pick<CrmOrder, "qty" | "urgent" | "price" | "method">): number {
  return orderPrice(o) + DELIVERY_PRICE[o.method];
}

/** Деньги по заказу: none — ещё не время (не выдан/не отправлен), pending — отправлен почтой, ждём деньги. */
export function moneyState(o: Pick<CrmOrder, "stage" | "moneyAt" | "returnedAt">): "none" | "pending" | "received" | "returned" {
  if (o.returnedAt) return "returned";
  if (o.moneyAt) return "received";
  return o.stage === "done" ? "pending" : "none";
}

/**
 * Графы доски: те же колонки плюс «Отправлен, ждём деньги» — почтовые посылки, которые уже ушли, а деньги не пришли.
 * Это не стадия: в базе и в темах Telegram такой заказ остаётся «Завершён» (columnOf).
 */
export type BoardColumn = Column | "unpaid";
export const BOARD_COLUMNS: BoardColumn[] = ["new", "production", "pickup", "ship", "unpaid", "done"];

export function boardColumnOf(o: Pick<CrmOrder, "stage" | "method" | "moneyAt" | "returnedAt">): BoardColumn {
  return isPostMethod(o.method) && moneyState(o) === "pending" ? "unpaid" : columnOf(o);
}

export function boardColumnLabel(c: BoardColumn): string {
  return c === "unpaid" ? "⏳ Отправлен, ждём деньги" : columnLabel(c);
}

/** Что сохранить, когда заказ перетащили в графу доски. */
export function dropPatch(o: CrmOrder, to: BoardColumn): { ok: true; patch: OrderPatch } | { ok: false; error: string } {
  if (to === "unpaid") {
    if (!isPostMethod(o.method)) return { ok: false, error: "Эта графа — только для отправленных почтой" };
    // Дату получения денег случайным перетаскиванием не стираем: отмена — кнопкой в карточке.
    if (o.stage === "done") return { ok: false, error: "Оплата уже отмечена — изменить можно в карточке заказа" };
    return { ok: true, patch: { stage: "done" } };
  }
  if (to === "done" && boardColumnOf(o) === "unpaid") return { ok: true, patch: { money: "received" } };
  return { ok: true, patch: { stage: stageOfColumn(to) } };
}

/** Через сколько дней после отправки ожидание денег считается долгим (утренняя сводка и доска). */
export const MONEY_WAIT_DAYS = 10;

/**
 * Когда трек-код появился у заказа — по записям истории. Исправление кода (опечатка) дату не сдвигает,
 * а вот стёрли и вписали заново — считаем с последнего заполнения.
 */
export function trackFilledAt(history: { action?: unknown; details?: unknown; created_at?: unknown }[]): string | null {
  let at: string | null = null;
  for (const h of history) {
    const change = (h.details as { track?: unknown } | null)?.track;
    if (h.action !== "field" || !Array.isArray(change) || change[0] || !change[1] || typeof h.created_at !== "string") continue;
    if (at === null || Date.parse(h.created_at) > Date.parse(at)) at = h.created_at;
  }
  return at;
}

/** Сколько дней прошло с этого момента (по календарю Кишинёва). */
export function daysSince(iso: string, now: Date): number {
  const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
  return Math.max(0, Math.round((utc(chisinauToday(now)) - utc(chisinauToday(new Date(iso)))) / 86400_000));
}

/** Ждём деньги: сверху те, что отправлены раньше всех; без трек-кода (дата отправки неизвестна) — в конце. */
export function sortUnpaid(list: CrmOrder[]): CrmOrder[] {
  const key = (o: CrmOrder) => (o.trackAt ? Date.parse(o.trackAt) : Number.MAX_SAFE_INTEGER);
  return [...list].sort((a, b) => key(a) - key(b) || Date.parse(a.stageChangedAt) - Date.parse(b.stageChangedAt));
}

/** Себестоимость единиц, задаётся в отчётах (crm_settings). */
export type Costs = { keychain: number; box: number };
export const ZERO_COSTS: Costs = { keychain: 0, box: 0 };

/**
 * Подарочные коробки по правилу: 1 брелок — 1 коробка, 2 одинаковых — вместе в одну, 3 и больше — каждому своя.
 * Иначе (3 одинаковых «каждый как подарок», 2 разных) — число вписывают вручную.
 */
export function orderBoxes(o: Pick<CrmOrder, "qty" | "boxes">): { count: number; auto: boolean } {
  if (o.boxes !== null) return { count: o.boxes, auto: false };
  return { count: o.qty === 2 ? 1 : o.qty, auto: true };
}

export function orderCost(o: Pick<CrmOrder, "qty" | "boxes" | "extraCost">, c: Costs): number {
  return o.qty * c.keychain + orderBoxes(o).count * c.box + (o.extraCost ?? 0);
}

/** Срочные → ближайшая дата получения (без даты — ниже) → кто раньше пришёл. */
export function sortOrders(list: CrmOrder[]): CrmOrder[] {
  return [...list].sort((a, b) => {
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    if (a.wantedDate !== b.wantedDate) {
      if (a.wantedDate === null) return 1;
      if (b.wantedDate === null) return -1;
      return a.wantedDate < b.wantedDate ? -1 : 1;
    }
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
  });
}

/** «Завершён»: последние завершённые сверху. */
export function sortDone(list: CrmOrder[]): CrmOrder[] {
  return [...list].sort((a, b) => Date.parse(b.stageChangedAt) - Date.parse(a.stageChangedAt));
}

/**
 * Опрос приносит завершённые только с момента since — более старые берём из уже загруженных.
 * Вернули старый заказ в работу — у него новая stageChangedAt, он придёт в fresh и заменит прежнюю копию.
 */
export function mergeOrders(loaded: CrmOrder[], fresh: CrmOrder[], since: number): CrmOrder[] {
  const codes = new Set(fresh.map((o) => o.code));
  return [...fresh, ...loaded.filter((o) => o.stage === "done" && Date.parse(o.stageChangedAt) < since && !codes.has(o.code))];
}

export type OrderPatch = Partial<
  Pick<
    CrmOrder,
    "name" | "phone" | "wantedDate" | "urgent" | "method" | "postalCode" | "city" | "district" | "street" | "branch" | "address" | "qty" | "price" | "stage" | "boxes" | "extraCost" | "paid" | "track"
  >
> & {
  /** Деньги по заказу: получены / посылку вернули (не забрали) / снова ждём. */
  money?: "received" | "returned" | "pending";
};

const PATCH_KEYS: FieldKey[] = [
  "name", "phone", "wantedDate", "urgent", "method", "postalCode", "city", "district", "street", "branch", "address", "qty", "price", "stage", "boxes", "extraCost", "paid", "track",
];
const TEXT_LIMIT: Partial<Record<FieldKey, number>> = {
  postalCode: 20, city: 80, district: 80, street: 100, branch: 40, address: 150,
};
const DELIVERY_KEYS: FieldKey[] = ["method", "postalCode", "city", "district", "street", "branch", "address", "urgent"];

type FieldKey = Exclude<keyof OrderPatch, "money">;
type PatchResult = { ok: true; next: CrmOrder; changed: (keyof CrmOrder)[]; warnings: string[] } | { ok: false; error: string };

function cleanLine(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const v = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  return v || null;
}

export function applyPatch(current: CrmOrder, patch: OrderPatch, now: Date): PatchResult {
  const next: CrmOrder = { ...current };
  const fail = (error: string): PatchResult => ({ ok: false, error });

  for (const key of PATCH_KEYS) {
    if (!(key in patch)) continue;
    const value = patch[key];
    switch (key) {
      case "name": {
        const name = cleanLine(value, 60);
        if (!name) return fail("Имя не может быть пустым");
        next.name = name;
        break;
      }
      case "phone": {
        const check = normalizeMdPhone(typeof value === "string" ? value : "");
        if (!check.ok) return fail("Проверьте номер телефона");
        next.phone = formatMdPhone(check.digits);
        break;
      }
      case "wantedDate":
        if (value === null || value === "") next.wantedDate = null;
        else if (isDay(value)) next.wantedDate = value;
        else return fail("Неверная дата");
        break;
      case "urgent":
        next.urgent = value === true;
        break;
      case "paid":
        next.paid = value === true;
        break;
      case "method":
        if (!METHODS.includes(value as DeliveryMethod)) return fail("Неизвестный способ получения");
        next.method = value as DeliveryMethod;
        break;
      case "qty":
        if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > 20) return fail("Количество — от 1 до 20");
        next.qty = value as number;
        break;
      case "price":
        if (value === null) next.price = null;
        else if (!Number.isInteger(value)) return fail("Цена — целое число");
        else if ((value as number) < 0) return fail("Цена не может быть отрицательной");
        else next.price = value as number;
        break;
      case "boxes":
        if (value === null) next.boxes = null;
        else if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 40) return fail("Коробок — от 0 до 40");
        else next.boxes = value as number;
        break;
      case "extraCost":
        if (value === null) next.extraCost = null;
        else if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 100000) return fail("Расходы — целое число лей");
        else next.extraCost = value as number;
        break;
      case "stage":
        if (!STAGES.includes(value as Stage)) return fail("Неизвестная стадия");
        next.stage = value as Stage;
        break;
      case "track": {
        const track = typeof value === "string" ? value.replace(/\s+/g, "").toUpperCase() : "";
        if (!track) next.track = null;
        else if (!/^[A-Z0-9]{4,40}$/.test(track)) return fail("Трек-код — латинские буквы и цифры");
        else next.track = track;
        break;
      }
      default:
        next[key] = cleanLine(value, TEXT_LIMIT[key] ?? 100);
    }
  }

  // Поля других способов не храним: при смене способа они бы «всплывали» снова.
  if ("method" in patch) {
    if (next.method !== "posta") next.postalCode = next.district = next.street = null;
    if (!isPostMethod(next.method)) next.city = null;
    if (next.method !== "novapost") next.branch = null;
    if (!isCityDelivery(next.method)) next.address = null;
    if (!isPostMethod(next.method)) next.track = null;
  }
  if (next.track && !isPostMethod(next.method)) return fail("Трек-код — только для отправки почтой");

  // Обязательные поля способа проверяем, только когда правят доставку: правка имени у старого
  // заказа с неполным адресом не должна блокироваться.
  if (DELIVERY_KEYS.some((k) => k in patch)) {
    if (next.urgent && isPostMethod(next.method)) return fail("Срочно — только самовывоз, курьер или такси");
    if (next.method === "posta" && (!next.postalCode || !next.city || !next.district)) {
      return fail("Для почты нужны: индекс, город, район");
    }
    if (next.method === "novapost" && !next.branch) return fail("Для Nova Poshta нужен номер отделения");
    // Дату и срочность старого заказа без города менять можно: город нужен, когда правят саму доставку.
    if (next.method === "novapost" && !next.city && ("method" in patch || "city" in patch || "branch" in patch)) {
      return fail("Для Nova Poshta нужен город");
    }
    if (isCityDelivery(next.method) && !next.address) return fail(next.method === "taxi" ? "Для такси нужен адрес" : "Для курьера нужен адрес");
  }

  const warnings: string[] = [];
  if ("wantedDate" in patch && next.wantedDate && !next.urgent) {
    if (isPostMethod(next.method) && next.wantedDate < earliestDate(next.method, now)) {
      warnings.push("Дата раньше ближайшей для почты");
    } else if (next.wantedDate < chisinauToday(now)) {
      warnings.push("Дата уже прошла");
    }
  }

  // Деньги: предоплата и выдача (самовывоз/такси) — сразу «получены»; почта — «ждём», пока не отметят.
  const at = now.toISOString();
  if (patch.money === "returned" && !isPostMethod(next.method)) return fail("Возврат — только для почтовых отправлений");
  if (patch.money === "received") {
    next.moneyAt = at;
    next.returnedAt = null;
  } else if (patch.money === "returned") {
    next.returnedAt = at;
    next.moneyAt = null;
  } else if (patch.money === "pending") {
    next.moneyAt = next.paid ? next.moneyAt : null;
    next.returnedAt = null;
  }
  if ("paid" in patch && next.paid !== current.paid) {
    if (next.paid) next.moneyAt ??= at;
    else if (!(next.stage === "done" && !isPostMethod(next.method))) next.moneyAt = null;
  }
  if (next.stage !== current.stage) {
    if (next.stage === "done" && !isPostMethod(next.method)) next.moneyAt ??= at;
    if (current.stage === "done" && !next.paid) {
      next.moneyAt = null;
      next.returnedAt = null;
    }
  }

  if (!next.track) next.trackAt = null;
  else if (!current.track) next.trackAt = at;

  const tracked: (keyof CrmOrder)[] = [...PATCH_KEYS, "moneyAt", "returnedAt"];
  const changed = tracked.filter((k) => next[k] !== current[k]);
  if (next.stage !== current.stage) next.stageChangedAt = at;
  return { ok: true, next, changed, warnings };
}

/** Поля для пересборки подписи в чате (lib/order-fields.ts → setFieldLines). */
export function toFields(o: CrmOrder): OrderFields {
  const f: OrderFields = { name: o.name, phone: o.phone, urgent: o.urgent, method: o.method };
  if (o.wantedDate) f.wantedDate = o.wantedDate;
  for (const key of ["postalCode", "city", "district", "street", "branch", "address"] as const) {
    const value = o[key];
    if (value) f[key] = value;
  }
  return f;
}

const COLUMN_MAP: [keyof CrmOrder, string][] = [
  ["code", "code"], ["createdAt", "created_at"], ["stage", "stage"], ["stageChangedAt", "stage_changed_at"],
  ["name", "name"], ["phone", "phone"], ["wantedDate", "wanted_date"], ["urgent", "urgent"], ["method", "method"],
  ["postalCode", "postal_code"], ["city", "city"], ["district", "district"], ["street", "street"], ["branch", "branch"],
  ["address", "address"], ["qty", "qty"], ["price", "price"], ["lang", "lang"], ["source", "source"], ["pdfPath", "pdf_path"],
  ["tgChatId", "tg_chat_id"], ["tgMessageId", "tg_message_id"], ["tgCaption", "tg_caption"], ["tgThreadId", "tg_thread_id"], ["flags", "flags"],
  ["boxes", "boxes"], ["extraCost", "extra_cost"], ["moneyAt", "money_at"], ["returnedAt", "returned_at"], ["paid", "paid"], ["deletedAt", "deleted_at"], ["track", "track"],
];

/**
 * Таблица crm_orders допускает только прежние способы (check в миграции crm.sql), поэтому курьер хранится
 * как taxi с меткой в flags. Метка живёт только в базе: в CrmOrder это обычный method "courier" без неё.
 */
const COURIER_FLAG = "courier";

export function methodFromRow(row: { method?: unknown; flags?: unknown }): DeliveryMethod {
  const courier = row.method === "taxi" && Array.isArray(row.flags) && row.flags.includes(COURIER_FLAG);
  return courier ? "courier" : (row.method as DeliveryMethod);
}

export function rowToOrder(row: Record<string, unknown>): CrmOrder {
  const o = {} as Record<string, unknown>;
  for (const [camel, snake] of COLUMN_MAP) o[camel] = row[snake] ?? null;
  o.urgent = o.urgent === true;
  o.paid = o.paid === true;
  o.qty = typeof o.qty === "number" ? o.qty : 1;
  o.method = methodFromRow(row) ?? null;
  o.flags = Array.isArray(o.flags) ? o.flags.filter((f) => f !== COURIER_FLAG) : [];
  o.lang = o.lang === "ro" ? "ro" : "ru";
  o.tgChatId = o.tgChatId === null ? null : Number(o.tgChatId);
  o.commentsCount = typeof row.comments_count === "number" ? row.comments_count : 0;
  o.trackAt = o.track && Array.isArray(row.crm_history) ? trackFilledAt(row.crm_history) : null;
  return o as CrmOrder;
}

/** Меняется method — передавайте и flags: способ хранится в обоих (см. COURIER_FLAG). */
export function orderToRow(o: Partial<CrmOrder>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const [camel, snake] of COLUMN_MAP) {
    if (camel in o) row[snake] = o[camel];
  }
  if (o.method === "courier") {
    row.method = "taxi";
    row.flags = [...(o.flags ?? []), COURIER_FLAG];
  }
  return row;
}
