import LandingSwitch from "@/components/LandingSwitch";
import { faqCopy } from "@/lib/landing-copy";

/** Главная на одном из языков: разметка FAQPage и сам лендинг. Язык интерфейса задаёт адрес (LanguageContext). */
export default function HomePage({ lang }: { lang: "ru" | "ro" }) {
  // Те же вопросы, что видны на странице (в Landing вопрос с индексом 2 скрыт)
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: lang,
    mainEntity: faqCopy[lang]
      .filter((_, i) => i !== 2)
      .map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      {/* LandingSwitch показывает Landing, а макет LandingV2 только по флагу (lib/layout-flag.ts) */}
      <LandingSwitch />
    </>
  );
}
