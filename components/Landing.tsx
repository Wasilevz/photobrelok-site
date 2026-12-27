"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import FilmDateStamp from "@/components/FilmDateStamp";
import PhotoConstructor from "@/components/PhotoConstructor";
import { useLanguage } from "@/context/LanguageContext";
import {
  EMAIL,
  CONTACT_PHONE,
  CONTACT_PHONE_DISPLAY,
  TELEGRAM_URL,
  INSTAGRAM_URL,
  INSTAGRAM_DM_URL,
  ORDERS_DONE,
  telegramLink,
} from "@/lib/contacts";
import { track } from "@/lib/analytics";
import { landingCopy, faqCopy, photoTipsCopy } from "@/lib/landing-copy";
import { legalCopy } from "@/lib/legal-copy";
import { useConsent } from "@/lib/consent";
import { captureSource } from "@/lib/source";

function HeroLoop({ lang }: { lang: "ru" | "ro" }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  // Если человек сам поставил на паузу, прокрутка не должна возобновлять видео
  const userPaused = useRef(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      video.pause();
      userPaused.current = true;
      return;
    }
    video.play().then(() => track("video_play")).catch(() => {});
    if (typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) video.pause();
        else if (!userPaused.current) video.play().catch(() => {});
      },
      { threshold: 0.15 }
    );
    io.observe(video);
    return () => io.disconnect();
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    userPaused.current = !video.paused;
    track(video.paused ? "video_resume" : "video_pause");
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  };

  const label = playing
    ? lang === "ru" ? "Пауза" : "Pauză"
    : lang === "ru" ? "Воспроизвести видео" : "Redă videoclipul";

  return (
    <div className="hero-video-wrap">
      <div className="film-edge film-edge-top" aria-hidden="true">
        {["11", "PHOTOBRELOK 200", "12", "12A", "PHOTOBRELOK 200", "13"].map((mark, i) => (
          <span key={i}>{mark}</span>
        ))}
      </div>
      <div className="film-frames">
        <div className="film-frame" aria-hidden="true">
          <Image src="/images/gallery-5.jpg" alt="" fill sizes="(max-width: 599px) 250px, (max-width: 899px) 46vw, 36vw" />
        </div>
        <div className="film-frame film-frame-main">
          <video
            ref={videoRef}
            className="hero-video"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster="/media/hero-loop.jpg"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            aria-label={
              lang === "ru"
                ? "Видео: из катушки-брелока вытягивают плёнку с фотографиями"
                : "Video: filmul cu poze iese din caseta-breloc"
            }
          >
            <source src="/media/hero-loop.mp4" type="video/mp4" />
          </video>
          <button type="button" className="hero-video-toggle" onClick={togglePlay} aria-label={label}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5v14l11-7z" />}
            </svg>
          </button>
          <FilmDateStamp />
        </div>
        <div className="film-frame" aria-hidden="true">
          <Image src="/images/gallery-4.jpg" alt="" fill sizes="(max-width: 599px) 250px, (max-width: 899px) 46vw, 36vw" />
        </div>
      </div>
      <div className="film-edge film-edge-bottom" aria-hidden="true">
        {["11A", "12", "12A", "13"].map((mark) => (
          <span key={mark}>▸ {mark}</span>
        ))}
      </div>
    </div>
  );
}

// Сначала кадры, где видно сами фотографии на плёнке
const memories = [
  { src: "/images/gallery-2.jpg", alt: "Брелок-плёнка в руках / Breloc-film în mâini" },
  { src: "/images/gallery-5.jpg", alt: "Плёнка с семейными фото / Film cu poze de familie" },
  { src: "/images/gallery-4.jpg", alt: "Брелок с фото в руках / Breloc cu poze în mâini" },
  { src: "/images/gallery-3.jpg", alt: "Брелки-катушки на фоне цветов / Brelocuri lângă flori" },
  { src: "/images/gallery-1.jpg", alt: "Брелки на красной ткани со свечами / Brelocuri pe pânză roșie" },
];

const reviewShots = [
  {
    src: "/images/reviews/img_4352.jpg",
    alt: "Сторис клиента: брелок-плёнка, доставка 2–3 дня / Story client: breloc-film",
  },
  {
    src: "/images/reviews/img_4353.jpg",
    alt: "Отзыв: упаковка и брелок-плёнка / Recenzie: ambalaj și breloc-film",
  },
  {
    src: "/images/reviews/img_4354.jpg",
    alt: "Клиентка с брелком-плёнкой / Clientă cu breloc-film",
  },
  {
    src: "/images/reviews/img_4356.jpg",
    alt: "Сообщения клиентов о заказе / Mesaje de la clienți",
  },
  {
    src: "/images/reviews/img_4357.jpg",
    alt: "Благодарность за подарок / Mulțumiri pentru cadou",
  },
  {
    src: "/images/reviews/img_4358.jpg",
    alt: "Отзыв на румынском о брелоке / Recenzie în română",
  },
];

const exampleMeta = [
  { src: "/images/card-love.jpg", alt: "Пара с брелком-плёнкой / Pereche cu breloc-film" },
  { src: "/images/card-family.jpg", alt: "Семейные фото на плёнке / Poze de familie pe film" },
  { src: "/images/card-pets.jpg", alt: "Брелок с фото питомцев / Breloc cu animale" },
  { src: "/images/card-achievement.jpg", alt: "Брелок с фото выпускников / Breloc absolvire" },
];

/** Двуязычные alt хранятся как «RU / RO»: берём только язык интерфейса, чтобы скринридер не читал оба */
const altFor = (alt: string, lang: "ru" | "ro") => {
  const [ru, ro] = alt.split(" / ");
  return lang === "ro" ? (ro ?? ru) : ru;
};

export default function Landing() {
  const { lang, setLang } = useLanguage();
  const t = landingCopy[lang];
  const faq = faqCopy[lang];
  const photoTips = photoTipsCopy[lang];
  const [mobileCtaHidden, setMobileCtaHidden] = useState(false);
  // Нижняя панель не должна перекрывать главную кнопку: показываем её, только когда кнопка героя ушла с экрана
  const [heroCtaVisible, setHeroCtaVisible] = useState(true);
  const heroCtaRef = useRef<HTMLButtonElement>(null);
  const { decided: cookiesDecided } = useConsent();
  const [photoCount, setPhotoCount] = useState(0);
  const [ytReady, setYtReady] = useState(false);
  const howVideoRef = useRef<HTMLDivElement>(null);
  // Открыт первый вопрос: цена и состав — главное возражение
  const [openFaq, setOpenFaq] = useState<number[]>([0]);
  const builderRef = useRef<HTMLElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const subnavRef = useRef<HTMLElement>(null);
  const navItems = [
    ["steps", t.navHow],
    ["reviews", t.navReviews],
    ["price", t.navPrice],
    ["faq", t.navFaq],
  ] as const;
  // Какой раздел сейчас посередине экрана — его ссылка в шапке подсвечивается
  const [activeSection, setActiveSection] = useState<string | null>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const ids = ["steps", "reviews", "price", "faq"];
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveSection(entry.target.id);
        }
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    // Выше первого раздела ничего не подсвечиваем
    const onScroll = () => {
      const first = document.getElementById(ids[0]);
      if (first && first.getBoundingClientRect().top > window.innerHeight * 0.5) setActiveSection(null);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  // Активная ссылка в мобильной строке сама подъезжает в видимую часть (страницу при этом не двигаем)
  useEffect(() => {
    const row = subnavRef.current;
    if (!row || !activeSection) return;
    const link = row.querySelector<HTMLElement>(`[data-section="${activeSection}"]`);
    if (!link) return;
    const target = link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollTo({ left: Math.max(0, target), behavior: reduce ? "auto" : "smooth" });
  }, [activeSection]);

  // Плавное появление блоков при прокрутке. Класс motion-ready ставится только после запуска JS,
  // поэтому без скрипта (и при «уменьшить движение») всё видно сразу.
  // data-stagger стоит только на элементах, которые не пересоздаются при смене языка.
  useEffect(() => {
    const root = pageRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-stagger]"));
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    // Блоки, которые уже выше экрана (вернулись по якорю или после перезагрузки), показываем сразу
    for (const el of targets) {
      if (el.getBoundingClientRect().bottom < 0) el.classList.add("is-in");
      else io.observe(el);
    }
    root.classList.add("motion-ready");
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    track("hero_view");
    captureSource();
    const el = builderRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => setMobileCtaHidden(entry.isIntersecting),
      { threshold: 0.15 }
    );
    io.observe(el);

    const heroBtn = heroCtaRef.current;
    const heroIo = new IntersectionObserver(([entry]) => setHeroCtaVisible(entry.isIntersecting), { threshold: 0.6 });
    if (heroBtn) heroIo.observe(heroBtn);

    // Auto-play how-to video as soon as user scrolls down to it
    const videoEl = howVideoRef.current;
    let videoIo: IntersectionObserver | null = null;
    if (videoEl) {
      videoIo = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setYtReady(true);
            videoIo?.disconnect();
          }
        },
        { threshold: 0.25 }
      );
      videoIo.observe(videoEl);
    }

    const onSlots = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      if (typeof detail === "number") setPhotoCount(detail);
    };
    window.addEventListener("photobrelok_slots", onSlots);
    return () => {
      io.disconnect();
      heroIo.disconnect();
      videoIo?.disconnect();
      window.removeEventListener("photobrelok_slots", onSlots);
    };
  }, []);

  // source — какая именно кнопка нажата (hero, reviews, gift, final, sticky): нужно для воронки.
  // builder_start теперь считает только реальное начало выбора фото (в конструкторе).
  const scrollToBuilder = (source: string) => {
    track("hero_cta", { source });
    const el = document.getElementById("constructor") || document.getElementById("builder");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="pb" ref={pageRef}>
      <a className="skip-link" href="#top">
        {lang === "ru" ? "Перейти к содержимому" : "Salt la conținut"}
      </a>
      <header className="hd">
        <div className="wrap hd-bar">
          <a className="logo" href="#top">
            PHOTO<span>BRELOK</span>
          </a>
          <nav className="hd-nav-links" aria-label={lang === "ru" ? "Разделы" : "Secțiuni"}>
            {navItems.map(([id, label]) => (
              <a
                key={id}
                href={`#${id}`}
                className={activeSection === id ? "is-active" : undefined}
                aria-current={activeSection === id ? "location" : undefined}
                onClick={() => track("nav_click", { section: id, place: "header" })}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="hd-actions">
            <button
              type="button"
              className={`hd-cta ${heroCtaVisible || mobileCtaHidden ? "hd-cta-hidden" : ""}`}
              onClick={() => scrollToBuilder("header")}
              tabIndex={heroCtaVisible || mobileCtaHidden ? -1 : 0}
              aria-hidden={heroCtaVisible || mobileCtaHidden}
            >
              <span className="hd-cta-price">{t.priceChip}</span>
              <span>{t.heroCta}</span>
            </button>
            <div className="lang-seg" role="group" aria-label={lang === "ru" ? "Язык сайта" : "Limba site-ului"}>
              {(["ru", "ro"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  className="lang-seg-btn"
                  data-testid={code === lang ? undefined : "lang-switch"}
                  aria-pressed={lang === code}
                  lang={code}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (lang !== code) setLang(code);
                  }}
                  aria-label={code === "ru" ? "Русский" : "Română"}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
            <a
              className="hd-chat"
              href={telegramLink(lang === "ru" ? "Здравствуйте! У меня вопрос о брелке." : "Bună ziua! Am o întrebare despre breloc.")}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => track("telegram_click", { source: "header" })}
              aria-label={`${t.headerChat} — Telegram`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M21 4L3 11l6 2 2 6 3-4 5 4 2-15z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
              <span className="hd-chat-label">{t.headerChat}</span>
            </a>
          </div>
        </div>
        {/* Телефон и планшет: те же разделы строкой под шапкой, листается пальцем */}
        <nav className="hd-subnav" ref={subnavRef} aria-label={lang === "ru" ? "Разделы" : "Secțiuni"}>
          {navItems.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              data-section={id}
              className={activeSection === id ? "is-active" : undefined}
              aria-current={activeSection === id ? "location" : undefined}
              onClick={() => track("nav_click", { section: id, place: "subnav" })}
            >
              {label}
            </a>
          ))}
        </nav>
      </header>

      <main id="top">
        <section className="hero">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <h1>
                {t.heroTitle}{" "}
                <small>{t.heroSubtitle}</small>
              </h1>
              <p className="hero-offer">
                <strong>{t.heroPrice}</strong>
                <span>{t.heroOffer}</span>
              </p>
              <button type="button" ref={heroCtaRef} className="hero-cta-btn" onClick={() => scrollToBuilder("hero")}>
                <span key={photoCount >= 6 ? "ready" : "start"} className="cta-swap">{photoCount >= 6 ? t.priceCta : t.heroCta}</span>
                <span className="cta-arrow" aria-hidden="true">→</span>
              </button>
              <p className="hero-lead">{t.heroLead}</p>
              <p className="hero-lead">{t.heroTiming}</p>
              <a className="hero-proof" href="#reviews">
                {ORDERS_DONE ? <strong>{t.proofCount.replace("{n}", ORDERS_DONE.toLocaleString(lang === "ru" ? "ru-RU" : "ro-RO"))}</strong> : null}
                <span>{t.proofLink}</span>
              </a>
            </div>
            <HeroLoop lang={lang} />
          </div>
        </section>

        <section className="memories" id="memories">
          <div className="wrap center" data-stagger>
            <h2>{t.memoriesTitle}</h2>
            <p className="lead">{t.memoriesLead}</p>
            <div
              className="memories-rail"
              data-stagger
              tabIndex={0}
              aria-label={lang === "ru" ? "Фотографии готовых брелоков" : "Fotografii brelocuri gata"}
            >
              {memories.map((item) => (
                <figure key={item.src}>
                  <Image
                    src={item.src}
                    alt={altFor(item.alt, lang)}
                    width={800}
                    height={1000}
                    sizes="(max-width: 767px) 62vw, 250px"
                    loading="lazy"
                  />
                </figure>
              ))}
            </div>
            <p className="memories-hint">{t.memoriesHint}</p>
          </div>
        </section>

        <section className="steps-sec" id="steps">
          <div className="wrap" data-stagger>
            <h2>{t.stepsTitle}</h2>
            <ol className="steps steps-strip">
              {[
                [t.step1, t.step1t],
                [t.step2, t.step2t],
                [t.step3, t.step3t],
              ].map(([title, text], i) => (
                <li className="step" key={title}>
                  <div className="step-num" aria-hidden="true">{i + 1}</div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="builder" id="builder" ref={builderRef}>
          <div className="wrap">
            <h2>{t.builderTitle}</h2>
            <p className="lead">{t.builderLead}</p>
          </div>
          <PhotoConstructor />
        </section>

        {/* Подсказка «какие фото выбрать» сразу под конструктором: здесь человек чаще всего сомневается */}
        <section className="tips-sec" id="tips">
          <div className="wrap" data-stagger>
            <h2>{t.tipsTitle}</h2>
            <p className="lead">{t.tipsLead}</p>
            <div className="tips-rail" role="region" tabIndex={0} aria-label={t.tipsTitle}>
              {photoTips.map((tip, i) => (
                <figure key={tip.title}>
                  <Image
                    src={exampleMeta[i].src}
                    alt={altFor(exampleMeta[i].alt, lang)}
                    width={900}
                    height={600}
                    sizes="(max-width: 899px) 78vw, 330px"
                    loading="lazy"
                  />
                  <figcaption>
                    <h3>{tip.title}</h3>
                    <p>{tip.text}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section id="reviews" className="reviews-sec">
          <div className="wrap" data-stagger>
            <h2>{t.reviewsTitle}</h2>
            <p className="lead">{t.reviewsLead}</p>

            <div className="reviews-wall occ-rail" data-stagger role="region" tabIndex={0} aria-label={t.reviewsTitle}>
              {reviewShots.map((shot) => (
                <figure key={shot.src} className="review-shot">
                  <Image
                    src={shot.src}
                    alt={altFor(shot.alt, lang)}
                    width={1200}
                    height={1800}
                    sizes="(max-width: 767px) 72vw, 280px"
                    loading="lazy"
                  />
                </figure>
              ))}
            </div>
          </div>
        </section>

        <section id="price" className="offer-sec">
          <div className="wrap">
            <div className="offer-grid" data-stagger>
              <div className="offer-card">
                <h2 className="offer-title">{t.priceTitle}</h2>
                <div className="offer-price">{t.priceBig}</div>
                <p className="offer-price-anchor">
                  <span>{t.priceAnchor}</span>
                </p>
                <div className="offer-divider" />
                <ul className="offer-list offer-include">
                  {t.includeItems.map((item) => (
                    <li key={item}>
                      <span className="offer-icon" aria-hidden="true">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
                          <path d="M8 12.5l2.5 2.5L16 9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                      <div>
                        <span>{item}</span>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="offer-second">{t.secondOffer}</p>
                <button type="button" className="offer-cta" onClick={() => scrollToBuilder("price")}>
                  <span>{t.offerCta}</span>
                  <span className="cta-arrow" aria-hidden="true">→</span>
                </button>
              </div>
              <div className="offer-side">
                <figure className="offer-side-photo">
                  <Image
                    src="/media/hero-poster.jpg"
                    alt={lang === "ru" ? "Брелок-катушка на деревянной шкатулке" : "Breloc-casetă pe cutia din lemn"}
                    width={1080}
                    height={864}
                    sizes="(max-width: 899px) 100vw, 640px"
                    loading="lazy"
                  />
                  <figcaption>{t.offerPhotoCaption}</figcaption>
                </figure>
                <div className="offer-delivery">
                <h2 className="offer-delivery-title">{t.deliveryTitle}</h2>
                <div className="offer-delivery-row">
                  <div>
                    <div className="offer-delivery-head">
                      <strong>{t.deliveryPickup}</strong>
                      <em>{t.deliveryPickupPrice}</em>
                    </div>
                    <p>{t.deliveryPickupPlace}</p>
                  </div>
                </div>
                <div className="offer-delivery-row">
                  <div>
                    <div className="offer-delivery-head">
                      <strong>{t.deliveryCourier}</strong>
                      <em>{t.deliveryCourierPrice}</em>
                    </div>
                    <p>{t.deliveryCourierNote}</p>
                  </div>
                </div>
                <div className="offer-delivery-row">
                  <div>
                    <div className="offer-delivery-head">
                      <strong>{t.deliveryPosta}</strong>
                      <em>{t.deliveryPostaPrice}</em>
                    </div>
                    <p>{t.deliveryPostaNote}</p>
                  </div>
                </div>
                <div className="offer-delivery-row">
                  <div>
                    <div className="offer-delivery-head">
                      <strong>{t.deliveryNova}</strong>
                      <em>{t.deliveryNovaPrice}</em>
                    </div>
                    <p>{t.deliveryNovaNote}</p>
                  </div>
                </div>
                <p className="offer-urgent">
                  <strong>{t.urgentTitle}</strong> {t.urgentText}
                </p>
              </div>
              </div>
            </div>
            <p className="offer-facts">{t.factsText}</p>
            <h2 className="offer-chat-title">{t.chatTitle}</h2>
            <div className="offer-chat-links">
              <a
                className="offer-tg offer-tg-btn"
                href={telegramLink(
                  lang === "ru"
                    ? "Здравствуйте! Хочу такой брелок."
                    : "Bună ziua! Vreau un astfel de breloc."
                )}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track("telegram_click", { source: "price_secondary" })}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21 4L3 11l6 2 2 6 3-4 5 4 2-15z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
                {lang === "ru" ? "Написать в Telegram" : "Scrie pe Telegram"}
              </a>
              <a
                className="offer-tg offer-tg-btn"
                href={INSTAGRAM_DM_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track("instagram_click", { source: "price_secondary" })}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="1.8" />
                  <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
                  <circle cx="17" cy="7" r="1.2" fill="currentColor" />
                </svg>
                {lang === "ru" ? "Написать в Instagram" : "Scrie pe Instagram"}
              </a>
            </div>
          </div>
        </section>

        <section id="how" className="video-sec">
          <div className="wrap center" data-stagger>
            <h2>{t.howUseTitle}</h2>
            <p className="lead">{t.howUseLead}</p>

            <div className="video-shell" ref={howVideoRef}>
              {ytReady ? (
                <iframe
                  src="https://www.youtube-nocookie.com/embed/ghOptgciqEU?autoplay=1&mute=1&playsinline=1&rel=0&modestbranding=1&loop=1&playlist=ghOptgciqEU"
                  title={t.howUseTitle}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              ) : (
                <button
                  type="button"
                  className="yt-facade"
                  onClick={() => setYtReady(true)}
                  aria-label={lang === "ru" ? "Смотреть видео" : "Vizionează videoclipul"}
                >
                  <img
                    src="https://i.ytimg.com/vi/ghOptgciqEU/hqdefault.jpg"
                    alt={t.howUseTitle}
                    loading="lazy"
                    className="yt-facade-thumb"
                  />
                  <span className="yt-facade-play" aria-hidden="true">
                    <svg viewBox="0 0 68 48" width="68" height="48">
                      <path d="M66.5 7.7a8.5 8.5 0 00-6-6C55.8 0 34 0 34 0S12.2 0 7.5 1.7a8.5 8.5 0 00-6 6C0 12.4 0 24 0 24s0 11.6 1.5 16.3a8.5 8.5 0 006 6C12.2 48 34 48 34 48s21.8 0 26.5-1.7a8.5 8.5 0 006-6C68 35.6 68 24 68 24s0-11.6-1.5-16.3z" fill="#f00"/>
                      <path d="M27 34l18-10-18-10v20z" fill="#fff"/>
                    </svg>
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="faq" id="faq">
          <div className="wrap-narrow" data-stagger>
            <h2>{t.faqTitle}</h2>
            {faq.map((item, i) => {
              // вопрос «А если не понравится?» (индекс 2) не показываем: обещание «не платите» снято
              if (i === 2) return null;
              const isOpen = openFaq.includes(i);
              return (
                <div className="faq-item" key={item.q}>
                  <button
                    type="button"
                    className="faq-q"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpenFaq((current) =>
                        current.includes(i)
                          ? current.filter((index) => index !== i)
                          : [...current, i]
                      )
                    }
                  >
                    <span>{item.q}</span>
                    <span className="faq-sign" aria-hidden="true">+</span>
                  </button>
                  <div className="faq-a" hidden={!isOpen}>
                    <p>{item.a}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="final final-cta" id="order">
          <div className="wrap final-cta-grid" data-stagger>
            <div className="final-cta-copy">
              <h2 className="final-title">{t.finalTitle}</h2>
              <p className="final-lead">{t.finalLead}</p>
            </div>
            <div className="final-cta-actions">
              <button type="button" className="hero-cta-btn final-btn" onClick={() => scrollToBuilder("final")}>
                <span>{t.finalTg}</span>
                <span aria-hidden="true">→</span>
              </button>
              <p className="final-phone">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 006 6l1.5-2 4 1.5v3a2 2 0 01-2 2A15.5 15.5 0 014.5 5.5a2 2 0 012-2z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                </svg>
                <span>{t.finalCallLabel}</span>
                <a href={`tel:${CONTACT_PHONE}`}>{CONTACT_PHONE_DISPLAY}</a>
              </p>
              <p className="final-note">{t.finalNote}</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap">
          <div className="foot-logo">
            PHOTO<span>BRELOK</span>
          </div>
          <ul className="foot-list">
            <li>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 21s7-5.2 7-11a7 7 0 10-14 0c0 5.8 7 11 7 11z" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="12" cy="10" r="2.5" stroke="currentColor" strokeWidth="1.8" />
              </svg>
              <span>{t.footerAddress}</span>
            </li>
            <li>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
                <path d="M12 7v5l3.5 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <span>{t.footerHours}</span>
            </li>
          </ul>
          <p className="foot-note">{t.footerNote}</p>
          <p className="foot-trademark">{t.trademarkNote}</p>
          <div className="foot-divider" />
          <ul className="foot-list">
            <li>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
                <path d="M3 7l9 7 9-7" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
              <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
            </li>
            <li>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 006 6l1.5-2 4 1.5v3a2 2 0 01-2 2A15.5 15.5 0 014.5 5.5a2 2 0 012-2z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
              <a href={`tel:${CONTACT_PHONE}`}>{CONTACT_PHONE_DISPLAY}</a>
            </li>
          </ul>
          <div className="foot-social">
            <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M21 4L3 11l6 2 2 6 3-4 5 4 2-15z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              </svg>
              Telegram
            </a>
            <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
                <circle cx="17" cy="7" r="1.2" fill="currentColor" />
              </svg>
              Instagram
            </a>
          </div>
          <div className="foot-legal">
            <Link href="/privacy">{legalCopy[lang].nav.privacy}</Link>
            <span aria-hidden="true">·</span>
            <Link href="/cookies">{legalCopy[lang].nav.cookies}</Link>
          </div>
        </div>
      </footer>

      <aside className={`mobile-cta ${mobileCtaHidden || heroCtaVisible || !cookiesDecided ? "hidden" : ""}`} aria-label={lang === "ru" ? "Быстрый заказ" : "Comandă rapidă"}>
        <div className="mobile-cta-price">
          <div className="mobile-cta-amount">{t.priceChip}</div>
          <div className="mobile-cta-note" key={photoCount >= 6 ? "ready" : photoCount}>
            {photoCount >= 6
              ? (lang === "ru" ? `Фото: ${photoCount} · макет бесплатно` : `Poze: ${photoCount} · machetă gratuită`)
              : photoCount > 0
                ? (lang === "ru" ? `Добавьте ещё ${6 - photoCount} фото` : `Adaugă încă ${6 - photoCount} poze`)
                : t.mobileCtaNote}
          </div>
        </div>
        <button
          type="button"
          className={`hero-cta-btn mobile-cta-button${photoCount >= 6 ? " is-ready" : ""}`}
          onClick={() => {
            // 6 и больше фото: сразу открываем форму заказа, иначе ведём к конструктору
            if (photoCount >= 6) window.dispatchEvent(new CustomEvent("photobrelok_open_order"));
            else scrollToBuilder("sticky");
          }}
        >
          {photoCount >= 6 ? t.priceCta : photoCount > 0 ? t.mobileCtaMore : t.mobileCtaBtn}
        </button>
      </aside>
    </div>
  );
}
