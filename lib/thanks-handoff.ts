// Что форма заказа передаёт странице «Спасибо»: маленькие копии фото клиента и условия заказа.
// Лежит в sessionStorage этой вкладки, никуда не отправляется и пропадает вместе с вкладкой.
import { BASE_PRICE, EXTRA_PRICE, URGENT_PRICE } from "./order-price.ts";

export type ThanksHandoff = {
  /** data:-картинки для плёнки, по порядку макета */
  photos: string[];
  urgent: boolean;
  /** Самовывоз: про доставку на странице не пишем */
  pickup: boolean;
  /** Клиент уже добавил второй брелок (страницу обновили) */
  second: boolean;
};

export const EMPTY_HANDOFF: ThanksHandoff = { photos: [], urgent: false, pickup: false, second: false };

const key = (orderId: string) => `photobrelok_thanks_${orderId}`;
const THUMB_PX = 200;
/** Копии не должны задерживать переход: заказ уже принят. */
const THUMBS_TIMEOUT_MS = 1500;

/** Сумма за брелки без доставки. */
export function thanksTotal(qty: 1 | 2, urgent: boolean): number {
  return BASE_PRICE + (qty === 2 ? EXTRA_PRICE : 0) + (urgent ? URGENT_PRICE : 0);
}

export function parseHandoff(raw: string | null): ThanksHandoff {
  if (!raw) return EMPTY_HANDOFF;
  try {
    const v = JSON.parse(raw) as Partial<ThanksHandoff> | null;
    if (!v || typeof v !== "object") return EMPTY_HANDOFF;
    return {
      photos: Array.isArray(v.photos) ? v.photos.filter((p) => typeof p === "string" && p.startsWith("data:image/")) : [],
      urgent: v.urgent === true,
      pickup: v.pickup === true,
      second: v.second === true,
    };
  } catch {
    return EMPTY_HANDOFF;
  }
}

export function readHandoffRaw(orderId: string): string | null {
  try {
    return window.sessionStorage.getItem(key(orderId));
  } catch {
    return null;
  }
}

export function saveHandoff(orderId: string, value: ThanksHandoff): void {
  try {
    window.sessionStorage.setItem(key(orderId), JSON.stringify(value));
  } catch {
    // Хранилище недоступно или полное: на плёнке будут фото-примеры
  }
}

function thumb(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = THUMB_PX;
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const ctx = canvas.getContext("2d");
        if (!ctx || !side) return resolve(null);
        ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, THUMB_PX, THUMB_PX);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      } catch {
        resolve(null);
      }
    };
    img.src = url;
  });
}

/** Маленькие квадратные копии фото. Не успели или не прочитались: просто без них. */
export async function makeThumbs(urls: string[]): Promise<string[]> {
  const timeout = new Promise<(string | null)[]>((resolve) => setTimeout(() => resolve([]), THUMBS_TIMEOUT_MS));
  const result = await Promise.race([Promise.all(urls.map(thumb)), timeout]);
  return result.filter((t): t is string => t !== null);
}
