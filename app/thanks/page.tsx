"use client";
import { Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { BASE_PRICE, EXTRA_PRICE } from "@/lib/order-price";
import { parseHandoff, readHandoffRaw, saveHandoff, thanksTotal } from "@/lib/thanks-handoff";
import s from "./thanks.module.css";

const SAMPLE_PHOTOS = ["kiss", "hands", "dance", "rocks"].map((n) => `/images/thanks/${n}.jpg`);
/** Кадров с каждой стороны от «−40%»: хватает на экран шириной 2600 px */
const FRAMES_PER_SIDE = 14;
const DISCOUNT = Math.round((1 - EXTRA_PRICE / BASE_PRICE) * 100);

const noSubscribe = () => () => {};

function readToken(orderId: string): string | undefined {
  try {
    return window.sessionStorage.getItem(`photobrelok_upsell_${orderId}`) || undefined;
  } catch {
    return undefined;
  }
}

function Film({ photos }: { photos: string[] }) {
  const frame = (i: number) => photos[((i % photos.length) + photos.length) % photos.length];
  // eslint-disable-next-line @next/next/no-img-element -- data:-картинки из этой же вкладки, оптимизировать нечего
  const img = (i: number) => <img key={i} src={frame(i)} alt="" />;
  const side = Array.from({ length: FRAMES_PER_SIDE }, (_, i) => i);
  return (
    <div className={s.strip} aria-hidden="true">
      {side.map((i) => img(i - FRAMES_PER_SIDE))}
      <b>−{DISCOUNT}%</b>
      {side.map((i) => img(i))}
    </div>
  );
}

function ThankYouContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId") || "";
  const payByCard = searchParams.get("pay") === "card";
  const { dict, lang } = useLanguage();
  const t = dict.thanks;

  const raw = useSyncExternalStore(noSubscribe, () => readHandoffRaw(orderId), () => null);
  const order = useMemo(() => parseHandoff(raw), [raw]);

  const [choice, setChoice] = useState<"added" | "one" | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);

  // Без номера заявки добавлять второй брелок не к чему
  const status = choice ?? (order.second ? "added" : orderId ? "offer" : "one");

  // После выбора экран меняется целиком: возвращаемся наверх и сообщаем об этом программе чтения с экрана
  useEffect(() => {
    if (!choice) return;
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [choice]);

  const addSecond = async () => {
    setIsLoading(true);
    setFailed(false);
    try {
      const res = await fetch("/api/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, token: readToken(orderId) }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      saveHandoff(orderId, { ...order, second: true });
      setChoice("added");
    } catch (error) {
      console.error("Второй брелок не добавлен:", error);
      setFailed(true);
    } finally {
      setIsLoading(false);
    }
  };

  const two = status !== "one";
  const [line1, line2] = {
    offer: [t.offerTitle, t.offerPrice(EXTRA_PRICE)],
    added: [t.addedTitle, t.addedStatus],
    one: [t.oneTitle, t.oneStatus],
  }[status];
  const lead = { offer: t.offerLead, added: t.addedLead, one: orderId ? t.oneLead : "" }[status];
  const payment = payByCard ? t.payByCard : t.payOnReceipt;
  const together = order.pickup ? t.pickupTogether : t.oneDelivery;
  const details = [...(status === "offer" ? [together] : [payment]), ...(order.urgent ? [t.withUrgent] : [])];

  return (
    <main className={`${s.page} ${lang === "ro" ? s.ro : ""} ${choice === "added" ? s.added : ""} ${two ? "" : s.single}`}>
      <div className={s.ok}>
        <div className={s.wrap}>
          <svg viewBox="0 0 44 44" fill="none" aria-hidden="true">
            <circle cx="22" cy="22" r="20" fill="#F7BD18" stroke="#211D18" strokeWidth="2.5" />
            <path d="M13 23l6.5 6.5L31.5 16" stroke="#211D18" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div>
            <strong>{orderId ? t.accepted(orderId) : t.acceptedNoId}</strong>
            <span>{t.mockupSoon}</span>
          </div>
        </div>
      </div>

      <section className={s.hero}>
        {two && <Film photos={order.photos.length > 0 ? order.photos : SAMPLE_PHOTOS} />}
        <div className={`${s.wrap} ${s.body}`}>
          <div className={s.text}>
            <h1 className={s.title} ref={title} tabIndex={-1}>
              <span>{line1}</span>{" "}
              <span>
                {line2}
                {status === "offer" && <del>{t.price(BASE_PRICE)}</del>}
              </span>
            </h1>
            {lead && <p className={s.lead}>{lead}</p>}
          </div>
          <div className={s.pic} aria-hidden="true">
            <Image src="/kodak.png" alt="" width={379} height={658} sizes="190px" priority />
            {two && <Image src="/kodak.png" alt="" width={379} height={658} sizes="190px" priority />}
          </div>
        </div>
      </section>

      <section className={s.deal}>
        <div className={s.wrap}>
          <div className={s.sum}>
            <div>
              <b>{two ? t.twoItems : t.oneItem}</b>
              {details.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <strong>{t.price(thanksTotal(two ? 2 : 1, order.urgent))}</strong>
          </div>
          {status !== "added" && orderId && (
            <button type="button" className={s.add} onClick={addSecond} disabled={isLoading}>
              {isLoading ? t.adding : status === "one" ? t.addLater(EXTRA_PRICE) : t.add}
            </button>
          )}
          {failed && (
            <p className={s.error} role="alert">
              {t.error}
            </p>
          )}
          {status === "offer" ? (
            <button type="button" className={s.quiet} onClick={() => setChoice("one")} disabled={isLoading}>
              {t.noThanks}
            </button>
          ) : (
            <Link className={s.quiet} href={lang === "ro" ? "/ro" : "/"}>
              {t.backToSite}
            </Link>
          )}
        </div>
      </section>
    </main>
  );
}

export default function ThankYouPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <ThankYouContent />
    </Suspense>
  );
}
