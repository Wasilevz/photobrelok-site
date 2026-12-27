import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { jsPDF } from "jspdf";
import { sendCapiEvents } from "@/lib/meta-capi";
import { clientIp, isSameOrigin, rateLimit } from "@/lib/antispam";
import { isPostMethod, readOrderDate, shipBy } from "@/lib/delivery-dates";
import { chatKeyboard } from "@/lib/crm/chat";
import { chatTopics } from "@/lib/crm/topics";
import { DELIVERY_PRICE, BASE_PRICE, type PostPayment, isPostPayment } from "@/lib/order-price";
import { paymentFlags } from "@/lib/crm/model";
import { addHistory, crmEnabled, insertOrder, saveOrder, uploadPdf } from "@/lib/crm/db";
import { intakeCaption } from "@/lib/crm/order-intake";
import { formatMdPhone, normalizeMdPhone } from "@/lib/phone";
import {
  type DeliveryMethod,
  buildDeliveryText,
  buildOrderCaption,
  cleanText,
  getTopicConfig,
  createUpsellToken,
  withUpsell,
  isDeliveryMethod,
  type UpsellRef,
} from "@/lib/telegram-orders";

const MIN_PHOTOS = 6;
const MAX_PHOTOS = 10;
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
const PHOTO_FETCH_TIMEOUT_MS = 15_000;

function generateOrderId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => chars[randomInt(chars.length)]).join("");
}

function getCloudinaryPhotoUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;

  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  if (!cloudName) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com") return null;
    if (url.username || url.password || url.port || url.search || url.hash) return null;

    const expectedPrefix = `/${cloudName}/image/upload/`;
    if (!url.pathname.startsWith(expectedPrefix)) return null;

    // Use Cloudinary's JPEG conversion so jsPDF receives a predictable image format.
    url.pathname = url.pathname.replace(
      `/${cloudName}/image/upload/`,
      `/${cloudName}/image/upload/f_jpg,q_auto:good/`,
    );
    return url.toString();
  } catch {
    return null;
  }
}

async function fetchPhotoAsBase64(url: string): Promise<string> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(PHOTO_FETCH_TIMEOUT_MS),
    redirect: "error",
  });

  if (!response.ok) throw new Error(`Photo fetch failed: ${response.status}`);

  const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "image/jpeg") throw new Error("Cloudinary did not return a JPEG");

  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > MAX_PHOTO_BYTES) throw new Error("Photo exceeds size limit");

  if (!response.body) throw new Error("Photo response is empty");

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_PHOTO_BYTES) {
        await reader.cancel();
        throw new Error("Photo exceeds size limit");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) throw new Error("Photo response is empty");
  const buffer = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
  return buffer.toString("base64");
}

export async function POST(request: Request) {
  // Язык ответа об ошибках: заголовок X-Lang от сайта, затем поле lang из тела запроса.
  // Сообщения для менеджера (Telegram) остаются русскими.
  let isRo = request.headers.get("x-lang") === "ro";
  const t = (ru: string, ro: string) => (isRo ? ro : ru);
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: t("Запрос отклонён", "Cererea a fost respinsă") }, { status: 403 });
    }
    // 5 заказов в час с одного IP — для живого клиента с запасом
    if (!rateLimit(`order:${clientIp(request)}`, 5, 60 * 60 * 1000)) {
      return NextResponse.json({ error: t("Слишком много заказов. Попробуйте позже или напишите нам в Telegram.", "Prea multe comenzi. Încearcă mai târziu sau scrie-ne pe Telegram.") }, { status: 429 });
    }

    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > 64 * 1024) {
      return NextResponse.json({ error: t("Слишком большой запрос", "Cererea este prea mare") }, { status: 413 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: t("Некорректный JSON", "Date incorecte") }, { status: 400 });
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: t("Некорректные данные заказа", "Datele comenzii sunt incorecte") }, { status: 400 });
    }

    const { name, phone, photoUrls, lang, delivery, marketingConsent, website, source, second, wantedDate, urgent, payment } = body as Record<string, unknown>;
    if (lang === "ro") isRo = true;

    // Honeypot: скрытое поле. Раньше заказ с ним молча отбрасывался, но автозаполнение браузера
    // заполняло его у живых клиентов, и заказы терялись. Теперь заказ доходит с пометкой для менеджера.
    const honeypotHit = typeof website === "string" && website.trim() !== "";

    if (typeof name !== "string" || !name.trim() || name.length > 120) {
      return NextResponse.json({ error: t("Имя клиента обязательно", "Numele este obligatoriu") }, { status: 400 });
    }
    if (typeof phone !== "string" || !phone.trim() || phone.length > 40) {
      return NextResponse.json({ error: t("Телефон обязателен", "Telefonul este obligatoriu") }, { status: 400 });
    }
    if (!Array.isArray(photoUrls) || photoUrls.length < MIN_PHOTOS || photoUrls.length > MAX_PHOTOS) {
      const errorMsg =
        lang === "ro"
          ? "Sunt necesare între 6 și 10 poze"
          : "Нужно от 6 до 10 фото";
      return NextResponse.json({ error: errorMsg }, { status: 400 });
    }

    const cloudinaryUrls = photoUrls.map(getCloudinaryPhotoUrl);
    if (cloudinaryUrls.some((url) => url === null)) {
      return NextResponse.json({ error: t("Одно или несколько фото имеют некорректный адрес. Загрузите их повторно.", "Una sau mai multe poze au o adresă incorectă. Încarcă-le din nou.") }, { status: 400 });
    }

    if (!delivery || typeof delivery !== "object" || Array.isArray(delivery) || typeof (delivery as Record<string, unknown>).method !== "string") {
      return NextResponse.json({ error: t("Не выбран способ получения", "Alege modul de primire") }, { status: 400 });
    }
    const deliveryData = delivery as Record<string, unknown>;
    const method = deliveryData.method;

    if (method === "posta") {
      if (
        typeof deliveryData.postalCode !== "string" || !deliveryData.postalCode.trim() ||
        typeof deliveryData.city !== "string" || !deliveryData.city.trim() ||
        typeof deliveryData.district !== "string" || !deliveryData.district.trim()
      ) {
        return NextResponse.json({ error: t("Заполните адрес для Poșta Moldovei (индекс, город/село, район)", "Completează adresa pentru Poșta Moldovei (cod poștal, oraș/sat, raion)") }, { status: 400 });
      }
    } else if (method === "novapost") {
      if (typeof deliveryData.novaPostBranch !== "string" || !deliveryData.novaPostBranch.trim()) {
        return NextResponse.json({ error: t("Укажите номер отделения Nova Poshta", "Indică numărul filialei Nova Poshta") }, { status: 400 });
      }
      // Без поля города форма бывает только у вкладки, открытой до обновления сайта, — отсюда просьба обновить страницу.
      if (typeof deliveryData.city !== "string" || !cleanText(deliveryData.city, 80)) {
        return NextResponse.json({ error: t("Укажите город отделения Nova Poshta. Если поля «Город» нет — обновите страницу", "Indică orașul filialei Nova Poshta. Dacă nu vezi câmpul „Oraș” — reîncarcă pagina") }, { status: 400 });
      }
    } else if (method === "taxi") {
      if (typeof deliveryData.address !== "string" || !deliveryData.address.trim()) {
        return NextResponse.json({ error: t("Укажите адрес для доставки такси", "Indică adresa pentru livrarea cu taxiul") }, { status: 400 });
      }
    } else if (method === "courier") {
      if (typeof deliveryData.address !== "string" || !cleanText(deliveryData.address, 150)) {
        return NextResponse.json({ error: t("Укажите адрес доставки в Кишинёве", "Indică adresa de livrare din Chișinău") }, { status: 400 });
      }
    } else if (method !== "pickup" && method !== "later") {
      return NextResponse.json({ error: t("Некорректный способ получения", "Mod de primire incorect") }, { status: 400 });
    }

    // Желаемая дата и срочность: те же правила, что в форме (lib/delivery-dates.ts), плюс 30 минут запаса
    // для срочных — на тех, кто открыл форму до 18:00.
    const now = new Date();
    const orderDate = readOrderDate({ method, wantedDate, urgent, now, graceMinutes: 30 });
    if (!orderDate.ok) {
      const messages: Record<typeof orderDate.problem, [string, string]> = {
        format: ["Выберите дату получения", "Alege data primirii"],
        too_far: ["Выберите дату получения", "Alege data primirii"],
        too_early: ["Эта дата уже недоступна — выберите другую", "Această dată nu mai este disponibilă — alege alta"],
        urgent_post: ["Срочно — только самовывоз, курьер или такси", "Urgent — doar ridicare, curier sau taxi"],
        urgent_date: [
          "Срочный заказ готов в течение 24 часов. Обновите страницу и выберите срок ещё раз",
          "Comanda urgentă e gata în 24 de ore. Reîncarcă pagina și alege termenul din nou",
        ],
        urgent_late: [
          "Срочные заказы принимаем до 18:00. Выберите другую дату",
          "Comenzile urgente le primim până la 18:00. Alege altă dată",
        ],
        taxi_not_urgent: ["Такси — только для срочных заказов", "Taxiul — doar pentru comenzi urgente"],
      };
      return NextResponse.json({ error: t(...messages[orderDate.problem]) }, { status: 400 });
    }
    const phoneCheck = normalizeMdPhone(phone);
    if (!phoneCheck.ok) {
      return NextResponse.json({ error: t("Проверьте номер телефона", "Verifică numărul de telefon") }, { status: 400 });
    }

    const token = process.env.TELEGRAM_BOT_TOKEN;
    const topics = getTopicConfig();
    // Группа с темами получает заказ всегда, даже если её нет в TELEGRAM_CHAT_ID.
    const chatIds = [
      ...new Set([
        ...(process.env.TELEGRAM_CHAT_ID || "").split(",").map((id) => id.trim()).filter(Boolean),
        ...(topics ? [topics.chatId] : []),
      ]),
    ];
    if (!token || chatIds.length === 0) {
      console.error("Order delivery is not configured: missing Telegram token or chat ID");
      return NextResponse.json({ error: t("Не удалось принять заказ. Попробуйте позже или свяжитесь с нами напрямую.", "Nu am putut prelua comanda. Încearcă mai târziu sau contactează-ne direct.") }, { status: 500 });
    }

    const orderId = generateOrderId();
    const safeName = cleanText(name, 50);
    const safePhone = formatMdPhone(phoneCheck.digits);
    const numPhotos = cloudinaryUrls.length;

    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const photoSize = 25.5;
    const gap = 1.7;
    const leftOffset = 11.3;
    const rightOffset = 15;
    const stripHeight = 35;
    const stripWidth = leftOffset + numPhotos * photoSize + Math.max(0, numPhotos - 1) * gap + rightOffset;
    const startX = (297 - stripWidth) / 2;
    const startY = (210 - stripHeight) / 2;

    pdf.setFillColor(0, 0, 0);
    pdf.rect(startX, startY, stripWidth, stripHeight, "F");
    pdf.setDrawColor(200, 200, 200);
    pdf.setLineWidth(0.1);
    pdf.line(startX - 3, startY, startX + stripWidth + 3, startY);
    pdf.line(startX - 3, startY + stripHeight, startX + stripWidth + 3, startY + stripHeight);
    pdf.line(startX, startY - 3, startX, startY + stripHeight + 3);
    pdf.line(startX + stripWidth, startY - 3, startX + stripWidth, startY + stripHeight + 3);

    pdf.setFillColor(255, 255, 255);
    const circleRadius = 5.3 / 2;
    pdf.circle(startX + 2 + circleRadius, startY + stripHeight / 2, circleRadius, "F");

    const holeW = 2;
    const holeH = 2.5;
    const cornerR = 0.5;
    const step = 4.75;
    const holeMarginY = 1.125;
    for (let i = step * 2; i < stripWidth - holeW; i += step) {
      const currentX = startX + i;
      pdf.roundedRect(currentX, startY + holeMarginY, holeW, holeH, cornerR, cornerR, "F");
      pdf.roundedRect(currentX, startY + stripHeight - holeMarginY - holeH, holeW, holeH, cornerR, cornerR, "F");
    }

    const photoResults = await Promise.allSettled(
      (cloudinaryUrls as string[]).map((url) => fetchPhotoAsBase64(url)),
    );
    const failedPhotos = photoResults.filter((result) => result.status === "rejected").length;

    if (failedPhotos > 0) {
      console.error(`Order ${orderId}: ${failedPhotos} of ${numPhotos} photos could not be downloaded`);
      return NextResponse.json(
        { error: t("Не удалось подготовить все фотографии. Пожалуйста, отправьте заказ ещё раз.", "Nu am putut pregăti toate pozele. Trimite comanda încă o dată.") },
        { status: 502 },
      );
    }

    photoResults.forEach((result, index) => {
      if (result.status !== "fulfilled") return;
      const xPos = startX + leftOffset + index * (photoSize + gap);
      const yPos = startY + (stripHeight - photoSize) / 2;
      pdf.addImage(`data:image/jpeg;base64,${result.value}`, "JPEG", xPos, yPos, photoSize, photoSize);
    });

    const pdfBuffer = Buffer.from(pdf.output("arraybuffer"));
    const langNote = lang === "ro" ? "\n🌐 Клиент оформлял на румынском (по возможности говорите по-румынски)" : "";

    const deliveryMethod = method as DeliveryMethod;
    if (!isDeliveryMethod(deliveryMethod)) {
      return NextResponse.json({ error: t("Некорректный способ получения", "Mod de primire incorect") }, { status: 400 });
    }
    const deliveryText = buildDeliveryText(deliveryMethod, {
      postalCode: cleanText(deliveryData.postalCode, 20),
      city: cleanText(deliveryData.city, 80),
      district: cleanText(deliveryData.district, 80),
      street: cleanText(deliveryData.street, 100),
      branch: cleanText(deliveryData.novaPostBranch, 40),
      address: cleanText(deliveryData.address, 150),
    });

    // Как платит за почту. Вкладка, открытая до обновления сайта, поле не шлёт — тогда пометки нет.
    const pay: PostPayment | undefined = isPostMethod(deliveryMethod) && isPostPayment(payment) ? payment : undefined;

    // Откуда пришёл клиент (utm/реферер, без персональных данных): строка в подписи заказа
    const safeSource = cleanText(source, 80);
    const hasSecond = second === true;
    const baseCaption = buildOrderCaption({
      orderId,
      name: safeName,
      phone: safePhone,
      langNote,
      // Источник перехода в чате не показываем (лишняя информация); он сохраняется только в CRM.
      sourceLine: undefined,
      deliveryBlock: deliveryText,
      urgent: orderDate.urgent,
      wantedDate: orderDate.wantedDate,
      shipBy: orderDate.wantedDate ? shipBy(deliveryMethod, orderDate.wantedDate) : undefined,
      payment: pay && { pay, amount: BASE_PRICE + DELIVERY_PRICE[deliveryMethod] },
    });
    // Второй брелок, выбранный в форме, сразу попадает в подпись так же, как при добавлении на странице «Спасибо»
    const fullCaption = hasSecond ? withUpsell(baseCaption) : baseCaption;
    const captionText = honeypotHit ? `${fullCaption}\n🤖 Заполнено скрытое поле — проверьте, не спам ли` : fullCaption;
    if (honeypotHit) console.warn(`Order ${orderId}: honeypot field filled, delivering with a warning`);

    // CRM: заказ и копия PDF — в Supabase. Любой сбой здесь не мешает заказу дойти до чата:
    // сообщение просто получит пометку «⚠️ Не записан в CRM».
    const crmOn = crmEnabled();
    let savedToCrm = false;
    if (crmOn) {
      try {
        const pdfPath = await uploadPdf(orderId, pdfBuffer).catch((error) => {
          console.error(`Order ${orderId}: PDF not stored in CRM`, error);
          return null;
        });
        const at = new Date().toISOString();
        await insertOrder({
          code: orderId,
          createdAt: at,
          stage: "new",
          stageChangedAt: at,
          name: safeName,
          phone: safePhone,
          wantedDate: orderDate.wantedDate ?? null,
          urgent: orderDate.urgent,
          method: deliveryMethod,
          postalCode: cleanText(deliveryData.postalCode, 20) || null,
          city: cleanText(deliveryData.city, 80) || null,
          district: cleanText(deliveryData.district, 80) || null,
          street: cleanText(deliveryData.street, 100) || null,
          branch: cleanText(deliveryData.novaPostBranch, 40) || null,
          address: cleanText(deliveryData.address, 150) || null,
          qty: hasSecond ? 2 : 1,
          price: null,
          lang: lang === "ro" ? "ro" : "ru",
          source: safeSource || null,
          pdfPath,
          tgChatId: null,
          tgMessageId: null,
          tgCaption: null,
          flags: [...(honeypotHit ? ["honeypot"] : []), ...paymentFlags(pay)],
        });
        await addHistory(orderId, null, [{ action: "created", details: { source: safeSource || null } }]);
        savedToCrm = true;
      } catch (error) {
        console.error(`Order ${orderId}: not saved to CRM`, error);
      }
    }
    const chatCaption = crmOn ? intakeCaption(captionText, savedToCrm) : captionText;

    // Режим тем: заказ падает в тему «🆕 Новые» (нет её — в «В работе») с кнопкой «▶️ В производство».
    const crmTopics = crmOn && topics ? await chatTopics().catch(() => null) : null;
    const intakeThread = topics ? (crmTopics?.threads.new ?? topics.threads.work) : undefined;
    let deliveredToAtLeastOne = false;
    const upsellRefs: UpsellRef[] = [];
    for (const chatId of chatIds) {
      const tgFormData = new FormData();
      tgFormData.append("chat_id", chatId);
      if (topics && chatId === topics.chatId) {
        tgFormData.append("message_thread_id", String(intakeThread));
        const markup = chatKeyboard({ code: orderId, stage: "new", method: deliveryMethod }, process.env.TELEGRAM_BOT_USERNAME);
        if (markup.length > 0) tgFormData.append("reply_markup", JSON.stringify({ inline_keyboard: markup }));
      }
      tgFormData.append("document", new Blob([pdfBuffer], { type: "application/pdf" }), `Brelok_${orderId}.pdf`);
      tgFormData.append("caption", chatCaption);

      try {
        const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
          method: "POST",
          body: tgFormData,
          signal: AbortSignal.timeout(15_000),
        });
        if (tgRes.ok) {
          deliveredToAtLeastOne = true;
          const sent = (await tgRes.json().catch(() => null)) as { result?: { message_id?: number } } | null;
          const messageId = sent?.result?.message_id;
          if (typeof messageId === "number") {
            upsellRefs.push({
              chatId,
              messageId,
              threadId: topics && chatId === topics.chatId ? intakeThread : undefined,
            });
          }
        } else {
          const detail = await tgRes.json().catch(() => null) as { description?: string } | null;
          console.error(`Telegram delivery failed for order ${orderId}: ${tgRes.status} (chat ${chatId}) ${detail?.description ?? ""}`);
        }
      } catch (error) {
        console.error(`Telegram request failed for order ${orderId}`, error);
      }
    }

    // Запоминаем сообщение заказа в группе с темами: CRM будет править его подпись (без удаления).
    const groupRef = topics ? upsellRefs.find((ref) => ref.chatId === topics.chatId) : undefined;
    if (savedToCrm && groupRef) {
      await saveOrder(orderId, {
        tg_chat_id: Number(groupRef.chatId),
        tg_message_id: groupRef.messageId,
        tg_thread_id: intakeThread ?? null,
        tg_caption: chatCaption,
      }).catch(
        (error) => console.error(`Order ${orderId}: chat message not linked in CRM`, error),
      );
    }

    if (!deliveredToAtLeastOne) {
      return NextResponse.json(
        { error: t("Заказ не удалось передать менеджеру. Попробуйте ещё раз или свяжитесь с нами напрямую.", "Nu am putut transmite comanda managerului. Încearcă din nou sau contactează-ne direct.") },
        { status: 502 },
      );
    }

    // Meta Conversions API — только с согласия на маркетинг. Без него ни IP,
    // ни контакты клиента в Meta не передаются.
    if (marketingConsent === true) {
      const rawIds = (body as Record<string, unknown>).metaEventIds;
      const pickId = (v: unknown) =>
        typeof v === "string" && v.length > 0 && v.length <= 64 ? v : undefined;
      const eventIds =
        rawIds && typeof rawIds === "object" && !Array.isArray(rawIds)
          ? {
              lead: pickId((rawIds as Record<string, unknown>).lead),
              purchase: pickId((rawIds as Record<string, unknown>).purchase),
            }
          : {};
      await sendCapiEvents({
        orderId,
        name: safeName,
        phone: safePhone,
        eventIds,
        sourceUrl: request.headers.get("origin") || "https://photobrelok-site.vercel.app",
        clientIp: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined,
        userAgent: request.headers.get("user-agent") || undefined,
      });
    }

    // Токен для «добавить второй брелок» на странице «Спасибо» нужен, только если второй ещё не выбран
    const upsellToken = hasSecond ? null : createUpsellToken({ orderId, caption: chatCaption, refs: upsellRefs });
    return NextResponse.json({ success: true, orderId, upsellToken });
  } catch (error) {
    console.error("Order generation failed:", error);
    return NextResponse.json({ error: t("Не удалось подготовить заказ. Попробуйте ещё раз.", "Nu am putut pregăti comanda. Încearcă din nou.") }, { status: 500 });
  }
}
