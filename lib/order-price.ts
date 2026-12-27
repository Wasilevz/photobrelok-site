// Цены заказа в одном месте: их берут форма на сайте, подпись в Telegram и CRM.
// Чистый модуль без сети и локальных значений-импортов.
import type { DeliveryMethod } from "./order-fields.ts";

export const BASE_PRICE = 250;
export const EXTRA_PRICE = 150;
export const URGENT_PRICE = 100;

/** Доставка, как её видит клиент. Такси он оплачивает водителю. */
export const DELIVERY_PRICE: Record<DeliveryMethod, number> = {
  pickup: 0,
  courier: 100,
  posta: 30,
  novapost: 60,
  taxi: 0,
  later: 0,
};

/** Комиссия почты за перевод денег нам, от и до. Берётся, только если клиент платит на почте. */
export const POST_COMMISSION: Record<"posta" | "novapost", [number, number]> = {
  posta: [20, 30],
  novapost: [20, 20],
};

/** Как клиент платит за заказ почтой: переводом по MIA (без комиссии) или на почте при получении. */
export type PostPayment = "card" | "mail";

export function isPostPayment(value: unknown): value is PostPayment {
  return value === "card" || value === "mail";
}

/** «20» или «20–30». */
export function priceRange([from, to]: [number, number]): string {
  return from === to ? String(from) : `${from}–${to}`;
}
