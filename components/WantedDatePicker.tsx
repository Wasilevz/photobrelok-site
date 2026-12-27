"use client";

import React, { useState } from "react";
import { CalendarDays } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { addDays, earliestDate, formatDay, isPostMethod, latestDate, urgentDate, urgentOpen } from "@/lib/delivery-dates";

/** Способы, которые клиент выбирает в форме (такси — уточнение срочного самовывоза). */
export type FormMethod = "pickup" | "courier" | "posta" | "novapost";
export type WantedValue = { date: string; urgent: boolean };

interface Props {
  id: string;
  method: FormMethod;
  value: WantedValue | null;
  onChange: (value: WantedValue | null) => void;
  error?: string;
}

const pillClass =
  "flex flex-col justify-center px-2 py-2.5 rounded-xl border-2 transition-colors min-h-[48px] cursor-pointer text-sm border-[#D9D0BF] bg-white hover:border-[#191715] has-[:checked]:border-[#191715] has-[:checked]:bg-[#FFC400]/35 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#191715]";

/**
 * «Когда нужен брелок?» — кнопками, календарь только по «Другая дата».
 * Варианты зависят от способа: самовывоз и курьер — с послезавтра (и срочно — на завтра, если заказать до 18:00),
 * почта — с ближайшей реальной даты получения. Правила — lib/delivery-dates.ts (их же проверяет сервер).
 */
export default function WantedDatePicker({ id, method, value, onChange, error }: Props) {
  const { dict, lang } = useLanguage();
  const w = dict.orderModal.when;
  // «Сейчас» фиксируем при открытии формы, чтобы варианты не прыгали во время заполнения
  const [now] = useState(() => new Date());
  const [otherOpen, setOtherOpen] = useState(false);

  const isPost = isPostMethod(method);
  const first = earliestDate(method, now);
  const quick = [first, addDays(first, 1)];
  const showUrgent = !isPost && urgentOpen(now);
  const urgentDay = urgentDate(now);

  const selected = value?.urgent ? "urgent" : value && quick.includes(value.date) && !otherOpen ? value.date : value || otherOpen ? "other" : "";

  const errorId = `${id}-err`;

  return (
    <fieldset className="min-w-0 border-0 p-0 m-0" aria-describedby={error ? errorId : undefined}>
      <legend className="block text-[#191715] text-base font-bold mb-2 p-0">{method === "pickup" ? w.pickupTitle : method === "courier" ? w.courierTitle : w.postTitle}</legend>
      {isPost && <p className="text-[#5C564E] text-xs -mt-1 mb-2">{w.postHint}</p>}

      <div className="grid grid-cols-3 gap-2" id={id} tabIndex={-1}>
        {quick.map((day) => (
          <label key={day} className={pillClass}>
            <input
              type="radio"
              name={`${id}-choice`}
              className="sr-only"
              checked={selected === day}
              onChange={() => {
                setOtherOpen(false);
                onChange({ date: day, urgent: false });
              }}
            />
            <span className="whitespace-nowrap text-center font-semibold text-[#191715]">{formatDay(day, lang)}</span>
          </label>
        ))}
        <label className={pillClass}>
          <input
            type="radio"
            name={`${id}-choice`}
            className="sr-only"
            checked={selected === "other"}
            onChange={() => {
              setOtherOpen(true);
              if (value && (value.urgent || quick.includes(value.date))) onChange(null);
            }}
          />
          <span className="flex items-center justify-center gap-1.5 font-semibold text-[#191715]">
            <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
            {w.otherDate}
          </span>
        </label>

        {showUrgent && (
          <label className={`${pillClass} col-span-3 gap-0.5 px-3`}>
            <input
              type="radio"
              name={`${id}-choice`}
              className="sr-only"
              checked={selected === "urgent"}
              onChange={() => {
                setOtherOpen(false);
                onChange({ date: urgentDay, urgent: true });
              }}
            />
            <span className="flex items-baseline justify-between gap-2 font-semibold text-[#191715]">
              <span>{w.urgent(formatDay(urgentDay, lang))}</span>
              <span className="shrink-0">{w.urgentPrice}</span>
            </span>
            <span className="text-xs text-[#5C564E]">{w.urgentHint}</span>
          </label>
        )}
      </div>

      {selected === "other" && (
        <div className="mt-3">
          <label htmlFor={`${id}-other`} className="block text-[#5C564E] text-sm mb-1">{w.otherDateLabel}</label>
          <input
            id={`${id}-other`}
            type="date"
            autoComplete="off"
            min={first}
            max={latestDate(now)}
            value={value && !value.urgent ? value.date : ""}
            onChange={(e) => {
              const day = e.target.value;
              // Браузер может пропустить дату вне min/max при ручном вводе — проверяем сами
              onChange(day && day >= first && day <= latestDate(now) ? { date: day, urgent: false } : null);
            }}
            className={`w-full bg-white border rounded-lg px-4 py-3 text-base text-[#191715] min-h-[48px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#191715] ${error ? "border-[#B42318] border-2" : "border-[#D9D0BF]"}`}
          />
        </div>
      )}

      {error && (
        <p id={errorId} role="alert" className="text-[#B42318] text-sm mt-1 flex gap-1.5">
          <span aria-hidden="true">⚠</span>
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  );
}
