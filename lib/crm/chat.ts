// Чат производства: заказ лежит в теме своей стадии, под ним — кнопка следующего шага (одно нажатие),
// «Назад» на случай ошибки и ссылка в CRM. Чистые функции — без Telegram и базы.
import { COLUMNS, type Column, type CrmOrder, type OrderPatch, type Stage, STAGES, boardColumnLabel, boardColumnOf, columnLabel, columnOf, moneyState, nextStage, prevStage } from "./model.ts";
import { isPostMethod } from "../delivery-dates.ts";
import { crmAppUrl } from "./links.ts";

export type ChatButton = { text: string; callback_data: string } | { text: string; url: string };
export type StageThreads = Record<Column, number | undefined>;

type O = Pick<CrmOrder, "code" | "stage" | "method"> & Partial<Pick<CrmOrder, "moneyAt" | "returnedAt">>;

/** Подпись кнопки шага — одна и та же в чате и в CRM. */
export function stepLabel(o: Pick<CrmOrder, "stage" | "method">, to: Stage): string {
  if (to === "production") return o.stage === "done" ? "↩️ Вернуть в работу" : "▶️ В производство";
  if (to === "ready") return isPostMethod(o.method) ? "📦 Готов к отправке" : "🏪 Готов к выдаче";
  if (to === "done") return isPostMethod(o.method) ? "🏁 Отправлен — завершить" : "🏁 Выдан — завершить";
  return "↩️ Назад";
}

/** Быстрое действие под заказом в списке CRM: следующий шаг или «деньги получены» для отправленного почтой. */
export type QuickAction = { label: string; patch: OrderPatch; undo: OrderPatch; done: string };

export function quickAction(o: Pick<CrmOrder, "stage" | "method" | "moneyAt" | "returnedAt">): QuickAction | null {
  const next = nextStage(o.stage);
  if (next) return { label: stepLabel(o, next), patch: { stage: next }, undo: { stage: o.stage }, done: boardColumnLabel(boardColumnOf({ ...o, stage: next })) };
  if (isPostMethod(o.method) && moneyState(o) === "pending") {
    return { label: "💰 Деньги получены", patch: { money: "received" }, undo: { money: "pending" }, done: "💰 деньги получены" };
  }
  return null;
}

export function chatKeyboard(o: O, botUsername: string | undefined): ChatButton[][] {
  const rows: ChatButton[][] = [];
  const step = (to: Stage, text: string): ChatButton => ({ text, callback_data: `st:${o.code}:${to}` });
  const next = nextStage(o.stage);
  const prev = prevStage(o.stage);
  if (o.stage === "done") {
    // Почта отправлена: деньги придут, только если клиент заберёт посылку.
    const money = (m: "received" | "returned", text: string): ChatButton => ({ text, callback_data: `mn:${o.code}:${m}` });
    const state = moneyState({ stage: o.stage, moneyAt: o.moneyAt ?? null, returnedAt: o.returnedAt ?? null });
    if (isPostMethod(o.method) && state === "pending") rows.push([money("received", "💰 Деньги получены"), money("returned", "↩️ Не забрали (возврат)")]);
    if (state === "returned") rows.push([money("received", "💰 Деньги всё же получены")]);
    rows.push([step("production", stepLabel(o, "production"))]);
  }
  else {
    const row: ChatButton[] = [];
    if (next) row.push(step(next, stepLabel(o, next)));
    if (prev) row.push(step(prev, "↩️ Назад"));
    rows.push(row);
  }
  const url = crmAppUrl(o.code, botUsername);
  if (url) rows.push([{ text: "📋 Открыть в CRM", url }]);
  return rows;
}

export function parseStageCallback(data: string | undefined): { code: string; stage: Stage } | null {
  const m = /^st:([A-Z0-9]{6}):(\w+)$/.exec(data ?? "");
  if (!m || !STAGES.includes(m[2] as Stage)) return null;
  return { code: m[1], stage: m[2] as Stage };
}

export function parseMoneyCallback(data: string | undefined): { code: string; money: "received" | "returned" } | null {
  const m = /^mn:([A-Z0-9]{6}):(received|returned)$/.exec(data ?? "");
  return m ? { code: m[1], money: m[2] as "received" | "returned" } : null;
}

/** Тема для заказа. Пока нет отдельной темы «Новые» — новые лежат в «В работе». */
export function threadFor(o: Pick<CrmOrder, "stage" | "method">, threads: StageThreads): number | undefined {
  const column = columnOf(o);
  return threads[column] ?? (column === "new" ? threads.production : undefined);
}

/** Какие темы переименовать, чтобы их названия совпадали со стадиями CRM (saved — уже выставленные имена). */
export function topicRenames(threads: StageThreads, saved: Record<string, string>): { thread: number; name: string }[] {
  return COLUMNS.flatMap((c) => {
    const thread = threads[c];
    const name = columnLabel(c);
    return thread && saved[thread] !== name ? [{ thread, name }] : [];
  });
}

const GONE = /message to delete not found/i;

/**
 * Тема, где реально лежит сообщение, — по ответу Telegram на правку: у сообщения в теме есть message_thread_id,
 * у сообщения в общей теме его нет (это тема 1). Нет сообщения в ответе (ошибка, true) — неизвестно.
 */
export function actualThread(result: unknown): number | null {
  if (!result || typeof result !== "object") return null;
  const id = (result as { message_thread_id?: unknown }).message_thread_id;
  return typeof id === "number" ? id : 1;
}

/**
 * Перенос сообщения заказа в другую тему без дублей. Telegram не умеет двигать сообщения и не даёт боту удалять
 * сообщения старше 48 часов, поэтому: копия → удалить старое; старое не удалилось — убрать копию и оставить заказ
 * на месте. Возвращает номер нового сообщения или null (заказ остался в прежнем сообщении).
 * onStuck — режим разовой починки чата: старое не удалилось, копия остаётся (старое помечают, владелец удалит вручную).
 */
export async function moveMessage(io: {
  copy: () => Promise<number>;
  deleteOld: () => Promise<unknown>;
  deleteCopy: (messageId: number) => Promise<unknown>;
  onStuck?: () => Promise<unknown>;
}): Promise<number | null> {
  let copy: number;
  try {
    copy = await io.copy();
  } catch {
    return null;
  }
  try {
    await io.deleteOld();
    return copy;
  } catch (error) {
    if (GONE.test(error instanceof Error ? error.message : String(error))) return copy;
    if (io.onStuck) {
      await io.onStuck().catch(() => {});
      return copy;
    }
    await io.deleteCopy(copy).catch(() => {});
    return null;
  }
}
