"use client";

import React, { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { addDays, dayMonth, earliestDate, latestDate, longDay, weekdayIndex } from "@/lib/delivery-dates";
import type { FormMethod } from "@/lib/i18n";
import s from "./OrderModal.module.css";

const PAGE_DAYS = 28;

interface Props {
  method: FormMethod;
  value: string | null;
  now: Date;
  onPick: (day: string) => void;
  onClose: () => void;
}

/** Календарь нижним листом: четыре недели на экране, дни раньше ближайшего погашены. Правила — lib/delivery-dates.ts. */
export default function DateSheet({ method, value, now, onPick, onClose }: Props) {
  const { dict, lang } = useLanguage();
  const w = dict.orderModal.when;
  const ref = useRef<HTMLDialogElement>(null);

  const first = earliestDate(method, now);
  const last = latestDate(now);
  const origin = addDays(first, -weekdayIndex(first));
  const pageOf = (day: string) => {
    let page = 0;
    while (addDays(origin, (page + 1) * PAGE_DAYS) <= day) page += 1;
    return page;
  };
  const [page, setPage] = useState(() => (value && value >= first ? pageOf(value) : 0));

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    dialog?.querySelector<HTMLElement>("h2")?.focus();
  }, []);

  const start = addDays(origin, page * PAGE_DAYS);
  const days = Array.from({ length: PAGE_DAYS }, (_, i) => addDays(start, i));
  const end = days[PAGE_DAYS - 1];

  return (
    <dialog
      ref={ref}
      className={s.sheet}
      aria-labelledby="date-sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <button type="button" className={`${s.icon} ${s.sheetClose}`} onClick={onClose} aria-label={w.closeCalendar}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <h2 id="date-sheet-title" tabIndex={-1}>{w.labels[method]}?</h2>
      <p>{w.from(dayMonth(first, lang))}{method === "pickup" ? `, ${w.pickupHours}` : ""}</p>
      <div className={s.period}>
        <button type="button" className={s.icon} disabled={page === 0} onClick={() => setPage(page - 1)} aria-label={w.earlier}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <b aria-live="polite">{dayMonth(start, lang)} – {dayMonth(end, lang)}</b>
        <button type="button" className={s.icon} disabled={end >= last} onClick={() => setPage(page + 1)} aria-label={w.later}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>
      <div className={s.calendar}>
        {w.weekdays.map((name) => <span key={name} aria-hidden="true">{name}</span>)}
        {days.map((day) => (
          <button
            key={day}
            type="button"
            data-day={day}
            disabled={day < first || day > last}
            aria-pressed={day === value}
            aria-label={longDay(day, lang)}
            className={day === value ? s.chosen : undefined}
            onClick={() => onPick(day)}
          >
            {Number(day.slice(8))}
            {day.endsWith("-01") && <small>{dayMonth(day, lang).split(" ")[1].slice(0, 3)}</small>}
          </button>
        ))}
      </div>
    </dialog>
  );
}
