export const TELEGRAM_URL = "https://t.me/+37378238455";
export const TELEGRAM_PHONE = "+37378238455";
export const TELEGRAM_PHONE_DISPLAY = "078 238 455";
/** Контактный телефон для звонков (на сайте, в tel:-ссылках и разметке для поиска). Telegram — на номере выше. */
export const CONTACT_PHONE = "+37378126726";
export const CONTACT_PHONE_DISPLAY = "078 126 726";
export const EMAIL = "fotobrelokmd@gmail.com";
export const ADDRESS = "ул. Alexander Bernardazzi, 64, Кишинёв";
export const PRICE_MDL = 250;
export const MIN_PHOTOS = 1;
export const MAX_PHOTOS = 10;
export const LEAD_TIME = "1–2 дня";
/** Сколько подарков уже сделано — строка «Уже N подарков» на первом экране. null = строка без числа.
 *  Ставьте только реальное число (все каналы: сайт, Instagram, Telegram). */
export const ORDERS_DONE: number | null = 1350;
export const WORK_HOURS = "12:00–21:00";

/** Messengers — same number. Instagram handle: confirm with owner if it differs. */
export const WHATSAPP_URL = "https://wa.me/37378238455";
export const VIBER_URL = "viber://chat?number=%2B37378238455";
export const INSTAGRAM_URL = "https://www.instagram.com/photobrelok.md/";
/** Личные сообщения Instagram (Direct). Ник подтверждён владельцем: photobrelok.md */
export const INSTAGRAM_DM_URL = "https://ig.me/m/photobrelok.md";

export const DELIVERY_OPTIONS = {
  pickup: { label: "pickup", price: 0, days: null as string | null },
  posta: { label: "posta", price: 30, days: "2–4" },
  novapost: { label: "novapost", price: 60, days: "2–3" },
} as const;

export function telegramLink(text: string) {
  return `${TELEGRAM_URL}?text=${encodeURIComponent(text)}`;
}

export function formatDelivery(delivery: {
  method: string;
  postalCode?: string;
  street?: string;
  city?: string;
  district?: string;
  novaPostBranch?: string;
}): string {
  if (delivery.method === "posta") {
    const parts = [
      delivery.postalCode,
      delivery.city,
      delivery.district,
      delivery.street,
    ].filter(Boolean);
    return `Poșta Moldovei (30 лей): ${parts.join(", ")}`;
  }
  if (delivery.method === "novapost") {
    return `Nova Poshta (60 лей), ${delivery.city}, отделение №${delivery.novaPostBranch}`;
  }
  if (delivery.method === "later") {
    return "Способ получения — уточнит после макета";
  }
  return "Самовывоз — A. Bernardazzi 64, Кишинёв (бесплатно)";
}
