"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import DateSheet from "@/components/DateSheet";
import type { DeliveryMethod, FormMethod } from "@/lib/i18n";
import { dayMonth, earliestDate, isPostMethod, longDay, urgentDate, urgentOpen, validateWanted } from "@/lib/delivery-dates";
import { isDistrictCenter } from "@/lib/md-districts";
import { BASE_PRICE, DELIVERY_PRICE, POST_COMMISSION, type PostPayment, URGENT_PRICE, priceRange } from "@/lib/order-price";
import { formatMdPhone, normalizeMdPhone } from "@/lib/phone";
import s from "./OrderModal.module.css";

export interface DeliveryData {
  method: DeliveryMethod;
  surname?: string;
  postalCode?: string;
  street?: string;
  city?: string;
  district?: string;
  novaPostBranch?: string;
  address?: string;
}

export interface OrderFormData {
  name: string;
  phone: string;
  delivery: DeliveryData;
  website: string;
  wantedDate: string;
  urgent: boolean;
  /** Только для почты: перевод на карту или оплата на почте. */
  payment?: PostPayment;
}

export interface UploadProgress {
  uploaded: number;
  total: number;
  stage: "uploading" | "finishing";
}

interface OrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: OrderFormData) => void;
  isSubmitting: boolean;
  uploadProgress?: UploadProgress | null;
  /** Ошибка отправки. Показывается внутри формы: окно поверх страницы закрывает всё, что вне его. */
  submitError?: string | null;
  /** Ссылка «написать в Telegram», если отправить с сайта не вышло. */
  telegramFallback?: string | null;
  onDismissError?: () => void;
  onTelegramClick?: () => void;
}

const METHODS: FormMethod[] = ["pickup", "courier", "posta", "novapost"];
const MAP_URL = "https://www.google.com/maps/search/?api=1&query=Strada+Alexandru+Bernardazzi+64+Chisinau";

type TextKey = "address" | "city" | "index" | "district" | "street" | "branch" | "name" | "surname" | "phone";
type ErrorKey = TextKey | "date" | "consent";
type Errors = Partial<Record<ErrorKey, string>>;
const EMPTY: Record<TextKey, string> = { address: "", city: "", index: "", district: "", street: "", branch: "", name: "", surname: "", phone: "" };

/** 0 — способ, 1 — адрес и дата, 2 — контакты. */
type Step = 0 | 1 | 2;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ICONS: Record<FormMethod, string[]> = {
  pickup: ["M5 14v13h22V14M3 12l3-7h20l3 7c0 2-1.500 3.500-3.300 3.500S22.500 14 22.500 12c0 2-1.500 3.500-3.250 3.500S16 14 16 12c0 2-1.500 3.500-3.250 3.500S9.500 14 9.500 12c0 2-1.400 3.500-3.200 3.500S3 14 3 12z", "M13 27v-7h6v7"],
  courier: ["M4.500 24a3.500 3.500 0 107 0 3.500 3.500 0 10-7 0M21.500 24a3.500 3.500 0 107 0 3.500 3.500 0 10-7 0", "M11.500 24h8c0-5 2-7 4-8L21 7h-4M4 19c1-3 3-4 6-4h5l2 5", "M4 6h9v9H4z"],
  posta: ["M3 7h26v18H3z", "M3 8l13 10L29 8"],
  novapost: ["M4 10l12-6 12 6v13l-12 6-12-6z", "M4 10l12 6 12-6M16 16v13M10 7l12 6"],
};

function MethodIcon({ method }: { method: FormMethod }) {
  return (
    <svg className={s.wayIcon} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {ICONS[method].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

function Tick({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true"><path d="M3 10.500l4.500 4.500L17 5.500" /></svg>
  );
}

function Cross() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>;
}

/** «69123456» → «69 123 456». Пока номер не введён целиком, красим пробелами только обычный ввод без кода страны. */
function prettyPhone(value: string): string {
  const check = normalizeMdPhone(value);
  if (check.ok) return formatMdPhone(check.digits).slice("+373 ".length);
  const digits = value.replace(/\D/g, "");
  if (digits.length > 8 || value.trim().startsWith("+") || digits.startsWith("0")) return value;
  return [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5)].filter(Boolean).join(" ");
}

export default function OrderModal({ isOpen, onClose, onSubmit, isSubmitting, uploadProgress, submitError, telegramFallback, onDismissError, onTelegramClick }: OrderModalProps) {
  const { dict, lang } = useLanguage();
  const t = dict.orderModal;

  const [step, setStep] = useState<Step>(0);
  const [direction, setDirection] = useState<"" | "forward" | "back">("");
  const [method, setMethod] = useState<FormMethod>("pickup");
  const [text, setText] = useState(EMPTY);
  // Район подставлен сам по райцентру: пока человек его не правил, меняется вместе с городом
  const [districtAuto, setDistrictAuto] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [urgent, setUrgent] = useState(false);
  const [taxi, setTaxi] = useState(false);
  const [pay, setPay] = useState<PostPayment>("card");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(""); // honeypot
  const [errors, setErrors] = useState<Errors>({});
  const [now, setNow] = useState(() => new Date());
  const [calendar, setCalendar] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const leaveRef = useRef<HTMLDialogElement>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  const submitErrorRef = useRef<HTMLDivElement>(null);
  const pickedFrom = useRef<number | null>(null);

  const isPost = isPostMethod(method);
  const isUrgent = urgent && !isPost;
  const isTaxi = method === "pickup" && isUrgent && taxi;

  /* ---------- окно ---------- */

  const isDirty = step > 0 || consent || date !== null || Object.values(text).some((v) => v.trim() !== "");
  // Закрытие: не во время отправки; если что-то введено — спрашиваем, чтобы не потерять данные
  const requestClose = () => {
    if (isSubmitting) return;
    if (isDirty) setLeaving(true);
    else onClose();
  };
  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  });

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement as HTMLElement | null;
    // showModal(): нативная ловушка фокуса, inert-фон, Escape и возврат на активный элемент
    if (!dialog.open) dialog.showModal();
    // Фокус на заголовок (на мобильных не открываем клавиатуру автоматически)
    dialog.querySelector<HTMLElement>("h2")?.focus();

    const onCancel = (e: Event) => {
      if (e.target !== dialog) return; // Escape в календаре закрывает только календарь
      e.preventDefault();
      requestCloseRef.current();
    };
    dialog.addEventListener("cancel", onCancel);

    // Фон не должен прокручиваться под модалкой — иначе тапы «промахиваются» мимо полей
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.removeEventListener("cancel", onCancel);
      if (dialog.open) dialog.close();
      document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, [isOpen]);

  useEffect(() => {
    if (leaving && leaveRef.current && !leaveRef.current.open) leaveRef.current.showModal();
  }, [leaving]);

  // Ошибка отправки появилась — прокручиваем к ней
  useEffect(() => {
    if (submitError) submitErrorRef.current?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
  }, [submitError]);

  // Новый экран: наверх и фокус на заголовок. Выбранный способ при этом доезжает со своего места в списке
  const shownStep = useRef<Step>(0);
  useLayoutEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.scrollTop = 0;
    const target = dialog.querySelector<HTMLElement>("[data-focus]");
    target?.focus({ preventScroll: true });
    if (pickedFrom.current !== null && target?.animate && !calm()) {
      target.animate([{ transform: `translateY(${pickedFrom.current - target.getBoundingClientRect().top}px)` }, { transform: "none" }], {
        duration: 320,
        easing: "cubic-bezier(.22,1,.36,1)",
      });
    }
    pickedFrom.current = null;
  }, [step]);

  if (!isOpen) return null;

  const goTo = (next: Step) => {
    if (isSubmitting || next === step) return;
    setNow(new Date());
    setErrors({});
    onDismissError?.();
    setDirection(next > step ? "forward" : "back");
    setStep(next);
  };

  const pickMethod = (next: FormMethod, button: HTMLElement) => {
    const at = new Date();
    pickedFrom.current = button.getBoundingClientRect().top;
    setMethod(next);
    if (isPostMethod(next)) setUrgent(false);
    if (date && date < earliestDate(next, at)) setDate(null);
    setNow(at);
    setErrors({});
    setDirection("");
    setStep(1);
  };

  /* ---------- проверки ---------- */

  const check: Record<TextKey, () => string | undefined> = {
    address: () => (text.address.trim() ? undefined : t.place.addressError),
    city: () => (text.city.trim() ? undefined : t.place.cityError),
    index: () => (/^\d{4}$/.test(text.index) ? undefined : t.place.indexError),
    district: () => (text.district.trim() ? undefined : t.place.districtError),
    street: () => undefined,
    branch: () => (text.branch.trim() ? undefined : t.place.branchError),
    name: () => (text.name.trim() ? undefined : t.contacts.nameError),
    surname: () => (text.surname.trim() ? undefined : t.contacts.surnameError),
    phone: () => {
      const result = normalizeMdPhone(text.phone);
      if (result.ok) return undefined;
      if (result.reason === "empty") return t.contacts.phoneRequired;
      return result.reason === "foreign" ? t.contacts.phoneForeign : t.contacts.phoneDigits(result.count);
    },
  };

  /** Показывает ошибки и ставит фокус на первую: скринридер прочитает её через aria-describedby. */
  const showErrors = (found: [ErrorKey, string | undefined][]): boolean => {
    const bad = found.filter((x): x is [ErrorKey, string] => !!x[1]);
    setErrors(Object.fromEntries(bad));
    if (bad.length === 0) return false;
    const el = document.getElementById(`of-${bad[0][0]}`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
    if (!calm()) goRef.current?.animate?.([{ transform: "none" }, { transform: "translateX(-6px)" }, { transform: "translateX(5px)" }, { transform: "none" }], 280);
    return true;
  };

  const placeFields: TextKey[] =
    method === "posta" ? ["city", "index", "district"] : method === "novapost" ? ["city", "branch"] : method === "courier" ? ["address"] : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || step === 0) return;

    if (step === 1) {
      const wanted: [ErrorKey, string | undefined] = ["date", date || isUrgent ? undefined : t.when.chooseError];
      const fields = placeFields.map((k): [ErrorKey, string | undefined] => [k, check[k]()]);
      // Адрес такси стоит под датой, остальные поля — над ней
      if (!showErrors([...fields, wanted, ...(isTaxi ? [["address", check.address()] as [ErrorKey, string | undefined]] : [])])) goTo(2);
      return;
    }

    const fields: TextKey[] = method === "posta" ? ["name", "surname", "phone"] : ["name", "phone"];
    if (showErrors([...fields.map((k): [ErrorKey, string | undefined] => [k, check[k]()]), ["consent", consent ? undefined : t.consent.error]])) return;

    // Форма могла простоять открытой до полуночи или до 18:00: просроченный день лучше поменять здесь, чем получить отказ
    const at = new Date();
    const wantedDate = isUrgent ? urgentDate(now) : date;
    if (!wantedDate || validateWanted({ method, wantedDate, urgent: isUrgent, now: at, graceMinutes: 30 })) {
      setDate(null);
      setUrgent(false);
      goTo(1);
      setErrors({ date: t.when.expired });
      return;
    }

    const v = (k: TextKey) => text[k].trim();
    const delivery: DeliveryData =
      method === "posta"
        ? { method, surname: v("surname"), postalCode: v("index"), street: v("street"), city: v("city"), district: v("district") }
        : method === "novapost"
          ? { method, city: v("city"), novaPostBranch: v("branch") }
          : method === "courier"
            ? { method, address: v("address") }
            : isTaxi
              ? { method: "taxi", address: v("address") }
              : { method };
    const phone = normalizeMdPhone(text.phone);
    onDismissError?.();
    onSubmit({
      name: method === "posta" ? `${v("name")} ${v("surname")}` : v("name"),
      phone: phone.ok ? formatMdPhone(phone.digits) : v("phone"),
      delivery,
      website,
      wantedDate,
      urgent: isUrgent,
      ...(isPost ? { payment: pay } : {}),
    });
  };

  /* ---------- поля ---------- */

  const change = (key: TextKey, value: string) => {
    if (key === "index") value = value.replace(/\D/g, "").slice(0, 4);
    const next = { ...text, [key]: value };
    if (key === "district") setDistrictAuto(false);
    if (key === "city" && method === "posta" && (districtAuto || !text.district)) {
      const auto = isDistrictCenter(value);
      setDistrictAuto(auto);
      next.district = auto ? value.trim() : "";
    }
    setText(next);
    setErrors((prev) => (prev[key] || (key === "city" && prev.district) ? { ...prev, [key]: undefined, ...(next.district ? { district: undefined } : {}) } : prev));
  };

  // Enter переводит на следующее поле, а не отправляет форму
  const onInputKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const inputs = Array.from(dialogRef.current?.querySelectorAll<HTMLInputElement>("input[data-field]") ?? []);
    const next = inputs[inputs.indexOf(e.currentTarget) + 1];
    if (next) next.focus();
    else e.currentTarget.blur();
  };

  const field = (
    key: TextKey,
    label: string,
    placeholder: string,
    o: { prefix?: string; mode?: "numeric" | "tel"; max?: number; last?: boolean; optional?: boolean } = {},
  ) => {
    const error = errors[key];
    const filled = !o.optional && !!text[key].trim() && !check[key]();
    return (
      <div className={`${s.field} ${error ? s.bad : ""} ${filled ? s.ok : ""} ${key === "index" ? s.index : key === "phone" ? s.phone : ""}`}>
        <label htmlFor={`of-${key}`} className={s.label}>{label}</label>
        {o.prefix && <span aria-hidden="true" className={s.prefix}>{o.prefix}</span>}
        <input
          id={`of-${key}`}
          data-field=""
          // Имя без смысла: подсказки браузера заполняли поля чужими данными
          name={`f_${key.slice(0, 2)}x`}
          autoComplete="off"
          type={o.mode === "tel" ? "tel" : "text"}
          inputMode={o.mode}
          enterKeyHint={o.last ? "done" : "next"}
          maxLength={o.max ?? 80}
          value={text[key]}
          placeholder={placeholder}
          required={!o.optional}
          aria-invalid={!!error}
          aria-label={o.prefix ? `${label} ${o.prefix}` : undefined}
          aria-describedby={error ? `of-${key}-err` : undefined}
          onKeyDown={onInputKey}
          onChange={(e) => {
            const el = e.target;
            const typedAtEnd = el.selectionStart === el.value.length && !(e.nativeEvent as InputEvent).inputType?.startsWith("delete");
            change(key, key === "phone" && typedAtEnd ? prettyPhone(el.value) : el.value);
          }}
          onBlur={() => {
            if ((key === "phone" || key === "index") && text[key]) setErrors((prev) => ({ ...prev, [key]: check[key]() }));
          }}
        />
        {!o.optional && <Tick className={s.tick} />}
        {error && <p id={`of-${key}-err`} role="alert" className={s.error}>{error}</p>}
      </div>
    );
  };

  /* ---------- суммы ---------- */

  const deliveryPrice = DELIVERY_PRICE[method];
  const total = BASE_PRICE + deliveryPrice + (isUrgent ? URGENT_PRICE : 0);
  const commission = isPostMethod(method) ? POST_COMMISSION[method] : null;
  const fee = commission ? priceRange(commission) : "";
  const cardSum = t.lei(total);
  const mailSum = commission ? t.lei(priceRange([total + commission[0], total + commission[1]])) : cardSum;
  const payText = !isPost ? t.pay.onReceipt(cardSum) : pay === "card" ? t.pay.totalCard(cardSum) : t.pay.totalMail(mailSum);
  const priceLabel = (m: FormMethod) => (DELIVERY_PRICE[m] ? t.lei(DELIVERY_PRICE[m]) : t.free);
  const chosenDay = isUrgent ? urgentDate(now) : date;

  const where = isTaxi
    ? `${t.pay.taxi}, ${text.address.trim()}`
    : `${t.way.names[method]}, ${method === "pickup" ? "Bernardazzi 64" : text.address.trim()}`;

  const progressText = !uploadProgress ? t.submitting : uploadProgress.stage === "finishing" ? t.finishing : t.uploading(uploadProgress.uploaded, uploadProgress.total);
  const progressPart = !uploadProgress ? 0 : uploadProgress.stage === "finishing" ? 1 : uploadProgress.uploaded / (uploadProgress.total + 1);

  /* ---------- экраны ---------- */

  const wayScreen = (
    <>
      <div className={s.head}><h2 id="order-modal-title" tabIndex={-1} data-focus="">{t.way.title}</h2></div>
      <ul className={s.ways}>
        {METHODS.map((m) => (
          <li key={m}>
            <button type="button" className={s.way} data-way={m} onClick={(e) => pickMethod(m, e.currentTarget)}>
              <MethodIcon method={m} />
              <span><b>{t.way.names[m]}</b><small>{t.way.hints[m]}</small></span>
              <span className={`${s.price} ${DELIVERY_PRICE[m] ? "" : s.free}`}>{priceLabel(m)}</span>
              <svg className={s.chevron} viewBox="0 0 12 20" fill="none" stroke="currentColor" aria-hidden="true"><path d="M2 3l7 7-7 7" /></svg>
            </button>
          </li>
        ))}
      </ul>
      <p className={s.foot}>{t.way.postNote}</p>
    </>
  );

  const placeScreen = (
    <>
      <div className={`${s.head} ${s.headSel}`}>
        <button type="button" className={s.picked} data-focus="" onClick={() => goTo(0)} aria-label={`${t.way.names[method]}. ${t.change}`}>
          <MethodIcon method={method} />
          <span><b>{t.way.names[method]}</b><u>{t.change}</u></span>
          <span className={s.price}>{priceLabel(method)}</span>
        </button>
        {method === "pickup" && (
          <div className={`${s.plate} ${s.up}`}>
            <p>{t.place.pickupHere}</p>
            <strong>{t.place.pickupAddress}</strong>
            <p className={s.hours}><b>{t.place.pickupHours}</b>{t.place.pickupDays}</p>
            <a href={MAP_URL} target="_blank" rel="noopener noreferrer">{t.place.map}</a>
          </div>
        )}
      </div>

      {method === "courier" && <div className={s.up}>{field("address", t.place.address, t.place.addressPlaceholder, { max: 150, last: true })}</div>}
      {method === "posta" && (
        <div className={s.up}>
          <div className={s.two}>
            {field("city", t.place.city, t.place.cityPlaceholder)}
            {field("index", t.place.index, "2001", { prefix: "MD-", mode: "numeric", max: 8 })}
          </div>
          {field("district", t.place.district, t.place.districtPlaceholder)}
          {field("street", t.place.street, t.place.streetPlaceholder, { optional: true, last: true, max: 100 })}
        </div>
      )}
      {method === "novapost" && (
        <div className={`${s.two} ${s.up}`}>
          {field("city", t.place.city, t.place.cityPlaceholder)}
          {field("branch", t.place.branch, "25", { mode: "numeric", last: true, max: 40 })}
        </div>
      )}

      <button
        type="button"
        id="of-date"
        className={`${s.date} ${errors.date ? s.bad : ""}`}
        aria-haspopup="dialog"
        aria-describedby={errors.date ? "of-date-err" : undefined}
        onClick={() => setCalendar(true)}
      >
        <span className={s.label}>{t.when.labels[method]}</span>
        <b>{chosenDay ? longDay(chosenDay, lang) : t.when.choose}</b>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M4 6h16v14H4zM4 10.500h16M8 3v5M16 3v5" /></svg>
      </button>
      {errors.date && <p id="of-date-err" role="alert" className={s.error}>{errors.date}</p>}

      {!isPost && (urgentOpen(now) || urgent) && (
        <button
          type="button"
          role="switch"
          aria-checked={urgent}
          className={s.urgent}
          onClick={() => {
            setUrgent(!urgent);
            setTaxi(false);
            setErrors((prev) => ({ ...prev, date: undefined }));
          }}
        >
          <span><b>{t.when.urgent} <span>{t.when.urgentPrice}</span></b><small>{t.when.urgentHint}</small></span>
          <span className={s.switch} aria-hidden="true" />
        </button>
      )}
      {method === "pickup" && isUrgent && (
        <div className={s.up}>
          <div className={s.how} role="radiogroup" aria-label={t.when.howAria}>
            <button type="button" role="radio" aria-checked={!taxi} onClick={() => setTaxi(false)}>{t.when.howSelf}</button>
            <button type="button" role="radio" aria-checked={taxi} onClick={() => setTaxi(true)}>{t.when.howTaxi}</button>
          </div>
          {taxi && field("address", t.when.taxiAddress, t.place.addressPlaceholder, { max: 150, last: true })}
        </div>
      )}
    </>
  );

  const payRow = (key: PostPayment, title: string, hint: string, sum: string) => (
    <button type="button" role="radio" aria-checked={pay === key} className={s.pay} data-pay={key} onClick={() => setPay(key)}>
      <span className={s.radio} aria-hidden="true" />
      <span><b>{title}</b><small>{hint}</small></span>
      <strong>{sum}</strong>
    </button>
  );

  const contactsScreen = (
    <>
      <div className={s.head}><h2 id="order-modal-title" tabIndex={-1} data-focus="">{t.contacts.title}</h2></div>
      {method === "posta" ? (
        <div className={`${s.two} ${s.even}`}>
          {field("name", t.contacts.name, t.contacts.namePlaceholder, { max: 40 })}
          {field("surname", t.contacts.surname, t.contacts.surnamePlaceholder, { max: 40 })}
        </div>
      ) : (
        field("name", t.contacts.name, t.contacts.namePlaceholder, { max: 60 })
      )}
      {field("phone", t.contacts.phone, "69 123 456", { prefix: "+373", mode: "tel", max: 20, last: true })}

      {isPost ? (
        <div className={s.bill}>
          <h3 id="of-pay">{t.pay.title}</h3>
          <div role="radiogroup" aria-labelledby="of-pay">
            {payRow("card", t.pay.card, t.pay.cardHint, cardSum)}
            {payRow("mail", t.pay.mail, t.pay.mailHint(fee), mailSum)}
          </div>
          <p className={s.mix}>
            {pay === "card" ? t.pay.cardNote : t.pay.mailNote}<br />
            {pay === "card" ? t.pay.cardSum(deliveryPrice) : t.pay.mailSum(deliveryPrice, fee)}{" "}
            <button type="button" onClick={() => goTo(1)}>{t.way.names[method]}{date ? `, ${dayMonth(date, lang)}` : ""}</button>
          </p>
        </div>
      ) : (
        <div className={s.bill}>
          <p className={s.row}><span>{t.pay.keychain}</span><b>{t.lei(BASE_PRICE)}</b></p>
          <button type="button" className={s.row} onClick={() => goTo(1)}>
            <span>{where}</span>
            <b className={deliveryPrice || isTaxi ? "" : s.free}>{isTaxi ? t.pay.taxiPrice : priceLabel(method)}</b>
          </button>
          <button type="button" className={s.row} onClick={() => goTo(1)}>
            <span>{chosenDay ? (isUrgent ? t.pay.urgentTomorrow(dayMonth(chosenDay, lang)) : longDay(chosenDay, lang)) : ""}</span>
            <b>{isUrgent ? t.lei(URGENT_PRICE) : ""}</b>
          </button>
        </div>
      )}

      <div className={`${s.consent} ${errors.consent ? s.badConsent : ""}`}>
        <input
          id="of-consent"
          type="checkbox"
          checked={consent}
          required
          aria-invalid={!!errors.consent}
          aria-describedby={errors.consent ? "of-consent-err" : undefined}
          onChange={(e) => {
            setConsent(e.target.checked);
            setErrors((prev) => ({ ...prev, consent: undefined }));
          }}
        />
        <span className={s.box} aria-hidden="true"><Tick /></span>
        <span>
          <label htmlFor="of-consent">{t.consent.label}</label>{" "}
          <Link href="/privacy" target="_blank" rel="noopener noreferrer">{t.consent.link}</Link>
        </span>
      </div>
      {errors.consent && <p id="of-consent-err" role="alert" className={s.error}>{errors.consent}</p>}
      <p className={s.note}>{t.consent.photoNote}</p>

      {submitError && !isSubmitting && (
        <div ref={submitErrorRef} role="alert" className={s.fail}>
          <div className={s.failTop}>
            <span>{submitError}</span>
            {onDismissError && <button type="button" className={s.icon} onClick={onDismissError} aria-label={t.close}><Cross /></button>}
          </div>
          {telegramFallback && (
            <a href={telegramFallback} target="_blank" rel="noopener noreferrer" onClick={onTelegramClick}>{t.sendToTelegram}</a>
          )}
        </div>
      )}
    </>
  );

  return (
    <dialog ref={dialogRef} aria-labelledby={step === 1 ? undefined : "order-modal-title"} aria-label={step === 1 ? t.steps[1] : undefined} className={s.dialog}>
      {/* noValidate: все проверки и тексты ошибок — наши, на языке интерфейса */}
      <form onSubmit={handleSubmit} noValidate className={s.form}>
        <header className={s.top}>
          <div className={s.bar}>
            <button type="button" className={`${s.icon} ${step === 0 ? s.hidden : ""}`} onClick={() => goTo((step - 1) as Step)} aria-label={t.back}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <ol className={s.film}>
              {t.steps.map((label, i) => (
                <li key={label} className={i < step ? s.was : i === step ? s.now : undefined}>
                  <button
                    type="button"
                    disabled={i >= step || isSubmitting}
                    onClick={() => goTo(i as Step)}
                    aria-current={i === step ? "step" : undefined}
                    aria-label={t.stepAria(i + 1, label, i < step)}
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" className={s.icon} onClick={requestClose} aria-label={t.close}><Cross /></button>
          </div>
        </header>

        {/* Honeypot от ботов: скрыт от людей, скринридеров и автозаполнения */}
        <div aria-hidden="true" style={{ position: "absolute", left: -9999, height: 0, width: 0, overflow: "hidden" }}>
          {/* Имя поля без смысла для автозаполнения: «website» браузеры заполняли у живых клиентов */}
          <input type="text" name="hp_x7q" id="hp_x7q" tabIndex={-1} autoComplete="new-password" data-lpignore="true" data-1p-ignore value={website} onChange={(e) => setWebsite(e.target.value)} />
        </div>

        <div key={step} className={`${s.main} ${direction ? s[direction] : ""}`} inert={isSubmitting}>
          {step === 0 ? wayScreen : step === 1 ? placeScreen : contactsScreen}
        </div>

        {step > 0 && (
          <div className={s.dock}>
            {/* Не disabled при незаполненной форме: после нажатия видно, чего не хватает.
                Во время отправки повтор блокирует aria-disabled, фокус при этом не теряется. */}
            <button ref={goRef} type="submit" className={`${s.go} ${step === 2 ? s.final : ""}`} aria-disabled={isSubmitting}>
              {isSubmitting && <i className={s.fill} style={{ transform: `scaleX(${progressPart})` }} />}
              {step === 1 ? (
                <><span>{t.next}</span><span>{t.lei(total)}</span></>
              ) : (
                <span role={isSubmitting ? "status" : undefined}>{isSubmitting ? progressText : <>{t.submit}<small>{payText}</small></>}</span>
              )}
            </button>
          </div>
        )}
      </form>

      {calendar && (
        <DateSheet
          method={method}
          value={isUrgent ? null : date}
          now={now}
          onClose={() => setCalendar(false)}
          onPick={(day) => {
            setDate(day);
            setUrgent(false);
            setTaxi(false);
            setErrors((prev) => ({ ...prev, date: undefined }));
            // Короткая пауза, чтобы был виден выбранный день
            setTimeout(() => setCalendar(false), calm() ? 0 : 170);
          }}
        />
      )}

      {leaving && (
        <dialog ref={leaveRef} className={s.sheet} aria-labelledby="leave-title" onCancel={(e) => { e.preventDefault(); e.stopPropagation(); setLeaving(false); }}>
          <h2 id="leave-title">{t.closeTitle}</h2>
          <p>{t.closeText}</p>
          <button type="button" className={`${s.go} ${s.stay}`} onClick={() => setLeaving(false)}>{t.closeStay}</button>
          <button type="button" className={s.leave} onClick={onClose}>{t.closeLeave}</button>
        </dialog>
      )}
    </dialog>
  );
}
