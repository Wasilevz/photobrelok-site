// Supabase для CRM: только на сервере (сервисный ключ). Запрет владельца на удаления, кроме двух его решений:
// purgeOrder (кнопка «Удалить заказ») и purgeOldPdfs (PDF старше недели, копия в Telegram). Загрузка PDF без перезаписи.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { type Costs, type CrmOrder, ZERO_COSTS, methodFromRow, orderToRow, rowToOrder } from "./model.ts";
import type { CrmUser } from "./auth.ts";
import type { ReportRow } from "./reports.ts";
import type { Expense, ExpenseInput } from "./expenses.ts";
import { type PrintSettings, type Sender, parsePrint, parseSender } from "./post-forms/data.ts";

const BUCKET = "order-pdfs";

let client: SupabaseClient | null = null;

export function crmEnabled(): boolean {
  return !!process.env.SUPABASE_URL && !!process.env.SUPABASE_SERVICE_ROLE_KEY;
}

function db(): SupabaseClient {
  if (!crmEnabled()) throw new Error("CRM is not configured: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
  client ??= createClient(process.env.SUPABASE_URL as string, process.env.SUPABASE_SERVICE_ROLE_KEY as string, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

// crm_history — правки полей: из них узнаём, когда вписали трек-код (дата отправки). К запросу нужен .eq("crm_history.action", "field").
const ORDER_SELECT = "*, crm_comments(count), crm_history(action, details, created_at)";

function withCount(row: Record<string, unknown>): Record<string, unknown> {
  const agg = row.crm_comments as { count?: number }[] | undefined;
  return { ...row, comments_count: agg?.[0]?.count ?? 0 };
}

function fail(what: string, error: { message: string } | null): never {
  throw new Error(`CRM ${what}: ${error?.message ?? "unknown error"}`);
}

type NewOrder = Omit<CrmOrder, "commentsCount" | "boxes" | "extraCost" | "paid" | "deletedAt" | "tgThreadId" | "moneyAt" | "returnedAt" | "track" | "trackAt">;

export async function insertOrder(o: NewOrder): Promise<void> {
  const { error } = await db().from("crm_orders").insert(orderToRow(o));
  if (error) fail("insert", error);
}

export async function getOrder(code: string): Promise<CrmOrder | null> {
  const { data, error } = await db().from("crm_orders").select(ORDER_SELECT).eq("crm_history.action", "field").eq("code", code).maybeSingle();
  if (error) fail("get", error);
  return data ? rowToOrder(withCount(data)) : null;
}

const PAGE = 1000; // больше Supabase за один запрос не отдаёт

/** Доска: все незавершённые, завершённые за doneDays (без doneDays — все) и отправленные почтой без оплаты — за любой срок. С поиском — по всем заказам, без ограничения по сроку. */
export async function listOrders(opts: { doneDays?: number; q?: string }): Promise<CrmOrder[]> {
  let query = db().from("crm_orders").select(ORDER_SELECT).eq("crm_history.action", "field").is("deleted_at", null).order("created_at", { ascending: false }).order("code");
  const q = (opts.q ?? "").replace(/[^\p{L}\p{N}\s+]/gu, "").trim().slice(0, 40);
  if (q) {
    // Трек-код ищем и без пробелов: в SMS почты его могут написать «RR 123 456 789 MD». Значения в кавычках: в них бывают пробелы.
    const track = q.replace(/\s+/g, "");
    query = query.or(`name.ilike."*${q}*",phone.ilike."*${q}*",code.ilike."*${q}*",track.ilike."*${track}*"`);
  } else if (opts.doneDays !== undefined) {
    const since = new Date(Date.now() - opts.doneDays * 86400_000).toISOString();
    const unpaid = "and(stage.eq.done,money_at.is.null,returned_at.is.null,method.in.(posta,novapost))";
    query = query.or(`stage.neq.done,stage_changed_at.gte."${since}",${unpaid}`);
  }
  const orders: CrmOrder[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) fail("list", error);
    for (const row of data ?? []) orders.push(rowToOrder(withCount(row)));
    if ((data ?? []).length < PAGE) return orders;
  }
}

/** Только update — строки заказов никогда не удаляются. */
export async function saveOrder(code: string, row: Record<string, unknown>): Promise<void> {
  const { error } = await db().from("crm_orders").update(row).eq("code", code);
  if (error) fail("update", error);
}

async function orderId(code: string): Promise<string> {
  const { data, error } = await db().from("crm_orders").select("id").eq("code", code).maybeSingle();
  if (error) fail("lookup", error);
  if (!data) throw new Error(`CRM order ${code} not found`);
  return data.id as string;
}

export type HistoryAction = "created" | "imported" | "stage" | "field" | "comment";
export type HistoryEntry = { action: HistoryAction; details: object };

/** Записи истории заказа — одним запросом. actor null — действие сайта. */
export async function addHistory(code: string, actor: CrmUser | null, entries: HistoryEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const order_id = await orderId(code);
  const { error } = await db()
    .from("crm_history")
    .insert(entries.map((e) => ({ order_id, actor_id: actor?.id ?? null, actor_name: actor?.name ?? "Сайт", action: e.action, details: e.details })));
  if (error) fail("history", error);
}

export type CrmComment = { authorName: string; text: string; createdAt: string };
export type CrmHistoryItem = { actorName: string; action: HistoryAction; details: Record<string, unknown>; createdAt: string };
export type OrderDetails = { order: CrmOrder; comments: CrmComment[]; history: CrmHistoryItem[] };

type CommentRow = { author_name: string; text: string; created_at: string };
type HistoryRow = { actor_name: string; action: HistoryAction; details: Record<string, unknown> | null; created_at: string };
const toComment = (r: CommentRow): CrmComment => ({ authorName: r.author_name, text: r.text, createdAt: r.created_at });

/** Карточка заказа одним запросом: заказ, комментарии (старые сверху) и последние 100 записей истории. */
export async function getOrderDetails(code: string): Promise<OrderDetails | null> {
  const { data, error } = await db()
    .from("crm_orders")
    .select("*, crm_comments(author_name, text, created_at), crm_history(actor_name, action, details, created_at)")
    .eq("code", code)
    .order("created_at", { referencedTable: "crm_comments", ascending: true })
    .order("created_at", { referencedTable: "crm_history", ascending: false })
    .limit(100, { referencedTable: "crm_history" })
    .maybeSingle();
  if (error) fail("details", error);
  if (!data) return null;
  const comments = ((data.crm_comments ?? []) as CommentRow[]).map(toComment);
  const history = ((data.crm_history ?? []) as HistoryRow[]).map((r) => ({ actorName: r.actor_name, action: r.action, details: r.details ?? {}, createdAt: r.created_at }));
  return { order: rowToOrder({ ...data, comments_count: comments.length }), comments, history };
}

/** false — заказа нет. */
export async function addComment(code: string, actor: CrmUser, text: string): Promise<boolean> {
  const { data: order, error: e } = await db().from("crm_orders").select("id").eq("code", code).maybeSingle();
  if (e) fail("comment lookup", e);
  if (!order) return false;
  const { error } = await db().from("crm_comments").insert({ order_id: order.id, author_id: actor.id, author_name: actor.name, text });
  if (error) fail("comment", error);
  return true;
}

/** Кладёт PDF без перезаписи: если имя занято — <code>-2.pdf, <code>-3.pdf… Возвращает путь. */
export async function uploadPdf(code: string, pdf: Buffer): Promise<string> {
  for (let n = 1; n <= 9; n++) {
    const path = n === 1 ? `${code}.pdf` : `${code}-${n}.pdf`;
    const { error } = await db().storage.from(BUCKET).upload(path, pdf, { contentType: "application/pdf", upsert: false });
    if (!error) return path;
    if (!/exists|duplicate|409/i.test(error.message)) fail("pdf upload", error);
  }
  throw new Error(`CRM pdf upload: no free name for ${code}`);
}

/** Ссылка на 10 минут: view — открыть для просмотра, иначе браузер/Telegram сохраняет файл как Brelok_<код>.pdf. */
export async function signedPdfUrl(path: string, code: string, view = false): Promise<string> {
  const { data, error } = await db()
    .storage.from(BUCKET)
    .createSignedUrl(path, 600, view ? undefined : { download: `Brelok_${code}.pdf` });
  if (error || !data) fail("pdf link", error);
  return data.signedUrl;
}

/**
 * Строки для отчёта: пришедшие, оплаченные или вернувшиеся за период, плюс все, где ждём деньги (с запасом в сутки на часовой пояс —
 * точные границы по Кишинёву считает reports.ts).
 */
export async function reportRows(fromDay: string, toDay: string): Promise<ReportRow[]> {
  const since = new Date(new Date(`${fromDay}T00:00:00Z`).getTime() - 86400_000).toISOString();
  const until = new Date(new Date(`${toDay}T00:00:00Z`).getTime() + 2 * 86400_000).toISOString();
  const rows: ReportRow[] = [];
  for (let page = 0; page < 50; page++) {
    const { data, error } = await db()
      .from("crm_orders")
      .select("code, created_at, stage_changed_at, qty, urgent, price, stage, method, flags, boxes, extra_cost, money_at, returned_at")
      .is("deleted_at", null)
      .or(
        [
          `and(created_at.gte."${since}",created_at.lt."${until}")`,
          `and(money_at.gte."${since}",money_at.lt."${until}")`,
          `and(returned_at.gte."${since}",returned_at.lt."${until}")`,
          "and(stage.eq.done,money_at.is.null,returned_at.is.null)", // ждём деньги — за любой срок
        ].join(","),
      )
      .order("created_at", { ascending: true })
      .range(page * 1000, page * 1000 + 999);
    if (error) fail("report", error);
    for (const r of data ?? []) {
      rows.push({
        code: r.code, createdAt: r.created_at, stageChangedAt: r.stage_changed_at, qty: r.qty, urgent: r.urgent,
        price: r.price, stage: r.stage, method: methodFromRow(r), boxes: r.boxes, extraCost: r.extra_cost,
        moneyAt: r.money_at, returnedAt: r.returned_at,
      });
    }
    if ((data ?? []).length < 1000) break;
  }
  return rows;
}

export async function listExpenses(fromDay: string, toDay: string): Promise<Expense[]> {
  const { data, error } = await db()
    .from("crm_expenses")
    .select("id, day, amount, note, created_by")
    .gte("day", fromDay)
    .lte("day", toDay)
    .order("day", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) fail("expenses", error);
  return (data ?? []).map((r) => ({ id: r.id, day: r.day, amount: r.amount, note: r.note, createdBy: r.created_by }));
}

export async function addExpense(e: ExpenseInput, actor: CrmUser): Promise<void> {
  const { error } = await db().from("crm_expenses").insert({ ...e, created_by: actor.name, updated_by: actor.name });
  if (error) fail("expense add", error);
}

/** Расходы не удаляются: ошибочный ставят в 0. */
export async function updateExpense(id: string, patch: Partial<ExpenseInput>, actor: CrmUser): Promise<boolean> {
  const { data, error } = await db()
    .from("crm_expenses")
    .update({ ...patch, updated_by: actor.name, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) fail("expense update", error);
  return (data ?? []).length > 0;
}

/** Себестоимость единиц (лей). Пока не задана — нули. */
export async function getCosts(): Promise<Costs> {
  const { data, error } = await db().from("crm_settings").select("value").eq("key", "costs").maybeSingle();
  if (error) fail("settings", error);
  return parseCosts(data?.value) ?? ZERO_COSTS;
}

export async function saveCosts(costs: Costs, actor: CrmUser): Promise<void> {
  const { error } = await db()
    .from("crm_settings")
    .upsert({ key: "costs", value: costs, updated_at: new Date().toISOString(), updated_by: actor.name });
  if (error) fail("settings save", error);
}

export function parseCosts(value: unknown): Costs | null {
  const v = value as Record<string, unknown> | null;
  if (!v || typeof v !== "object") return null;
  const out = {} as Costs;
  for (const k of ["keychain", "box"] as const) {
    const n = v[k] ?? 0;
    if (!Number.isFinite(n) || (n as number) < 0 || (n as number) > 100000) return null;
    out[k] = Math.round((n as number) * 100) / 100;
  }
  return out;
}

/** Отправитель для почтовых бланков; null — ещё не заполнен. */
export async function getSender(): Promise<Sender | null> {
  const { data, error } = await db().from("crm_settings").select("value").eq("key", "sender").maybeSingle();
  if (error) fail("sender", error);
  if (!data) return null;
  const parsed = parseSender(data.value);
  return parsed.ok ? parsed.value : null;
}

export async function saveSender(sender: Sender, actor: CrmUser): Promise<void> {
  const { error } = await db()
    .from("crm_settings")
    .upsert({ key: "sender", value: sender, updated_at: new Date().toISOString(), updated_by: actor.name });
  if (error) fail("sender save", error);
}

/** Размеры бланков и сдвиг печати (мм). */
export async function getPrint(): Promise<PrintSettings> {
  const { data, error } = await db().from("crm_settings").select("value").eq("key", "print").maybeSingle();
  if (error) fail("print", error);
  return parsePrint(data?.value);
}

export async function savePrint(print: PrintSettings, actor: CrmUser): Promise<void> {
  const { error } = await db()
    .from("crm_settings")
    .upsert({ key: "print", value: print, updated_at: new Date().toISOString(), updated_by: actor.name });
  if (error) fail("print save", error);
}

/**
 * Полное удаление одного заказа (кнопка «Удалить заказ» с подтверждением; решение владельца):
 * PDF из хранилища, комментарии, история и сама строка. Больше нигде в коде удалений нет (см. lib/no-deletes.test.ts).
 */
export async function purgeOrder(code: string): Promise<{ pdfRemoved: boolean }> {
  const { data: row, error } = await db().from("crm_orders").select("id, pdf_path").eq("code", code).maybeSingle();
  if (error) fail("purge lookup", error);
  if (!row) return { pdfRemoved: false };
  let pdfRemoved = false;
  if (row.pdf_path) {
    const { error: e } = await db().storage.from(BUCKET).remove([row.pdf_path as string]);
    if (e) fail("purge pdf", e);
    pdfRemoved = true;
  }
  for (const table of ["crm_comments", "crm_history"]) {
    const { error: e } = await db().from(table).delete().eq("order_id", row.id);
    if (e) fail(`purge ${table}`, e);
  }
  const { error: e } = await db().from("crm_orders").delete().eq("id", row.id);
  if (e) fail("purge order", e);
  return { pdfRemoved };
}

/**
 * Утренний cron (решение владельца): PDF старше недели стираем из хранилища — копия остаётся в сообщении Telegram,
 * CRM тогда даёт ссылку на него. Заказы без сообщения в группе (tg_chat_id не -100…) не трогаем: там PDF единственный.
 */
export async function purgeOldPdfs(days = 7): Promise<number> {
  const before = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data, error } = await db()
    .from("crm_orders")
    .select("id, pdf_path")
    .not("pdf_path", "is", null)
    .not("tg_message_id", "is", null)
    .lte("tg_chat_id", -1_000_000_000_000)
    .lt("created_at", before)
    .limit(200);
  if (error) fail("old pdfs lookup", error);
  if (!data?.length) return 0;
  // Сначала файлы, потом пути: если обновление строк упадёт, завтра remove повторится вхолостую и пути обнулятся
  const { error: e } = await db().storage.from(BUCKET).remove(data.map((r) => r.pdf_path as string));
  if (e) fail("old pdfs remove", e);
  const { error: u } = await db().from("crm_orders").update({ pdf_path: null }).in("id", data.map((r) => r.id));
  if (u) fail("old pdfs unlink", u);
  return data.length;
}

/** Произвольная настройка CRM (crm_settings) — для служебных значений вроде номера темы «Новые». */
export async function getSetting<T>(key: string): Promise<T | null> {
  const { data, error } = await db().from("crm_settings").select("value").eq("key", key).maybeSingle();
  if (error) fail(`setting ${key}`, error);
  return (data?.value as T | undefined) ?? null;
}

export async function saveSetting(key: string, value: unknown): Promise<void> {
  const { error } = await db().from("crm_settings").upsert({ key, value, updated_at: new Date().toISOString(), updated_by: "CRM" });
  if (error) fail(`setting ${key} save`, error);
}
