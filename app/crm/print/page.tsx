"use client";

// Печать бланков почты: открывается в обычном браузере (внутри Telegram печати нет), сама загружает PDF
// по подписанной ссылке и сразу вызывает окно печати. На телефоне браузер PDF так не печатает — там кнопка «Открыть».
import { useEffect, useRef, useState } from "react";

type State = { step: "loading" } | { step: "error"; text: string } | { step: "ready"; pdf: string } | { step: "manual" };

/** Телефоны, планшеты и браузеры без встроенного просмотра PDF: печать из фрейма там не работает. */
function canPrintFrame(): boolean {
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return !mobile && navigator.pdfViewerEnabled !== false;
}

export default function PrintPage() {
  const [state, setState] = useState<State>({ step: "loading" });
  const [fileUrl, setFileUrl] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const printed = useRef(false);

  useEffect(() => {
    const abort = new AbortController();
    let pdf = "";
    const url = `/api/crm/post-forms/file${window.location.search}`;
    void (async () => {
      try {
        const res = await fetch(url, { cache: "no-store", signal: abort.signal });
        if (!res.ok) {
          const text = res.headers.get("content-type")?.startsWith("text/plain") ? await res.text() : "Не удалось подготовить бланк";
          return setState({ step: "error", text });
        }
        const blob = await res.blob();
        if (abort.signal.aborted) return;
        setFileUrl(`${url}&inline=1`);
        if (!canPrintFrame()) return setState({ step: "manual" });
        pdf = URL.createObjectURL(blob);
        setState({ step: "ready", pdf });
      } catch {
        if (!abort.signal.aborted) setState({ step: "error", text: "Нет связи" });
      }
    })();
    return () => {
      abort.abort();
      if (pdf) URL.revokeObjectURL(pdf);
    };
  }, []);

  const print = () => {
    frame.current?.contentWindow?.focus();
    frame.current?.contentWindow?.print();
  };
  const onFrameLoad = () => {
    if (printed.current) return;
    printed.current = true;
    print();
  };

  const link = "flex min-h-[48px] items-center justify-center rounded-lg border-2 border-[#191715] px-4 font-semibold";
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-3 p-4">
      <h1 className="text-lg font-bold">🖨 Печать бланка почты</h1>
      {state.step === "loading" && <p role="status">Готовим бланк…</p>}
      {state.step === "error" && (
        <p role="alert" className="rounded-xl bg-white p-4 text-[#B42318]">{state.text}. Вернитесь в CRM и нажмите кнопку печати ещё раз.</p>
      )}
      {state.step === "ready" && (
        <>
          <p className="text-sm text-[#5C564E]">
            Вставьте бланк в принтер. Масштаб — 100% («Фактический размер»), размер бумаги — как у бланка. После печати вкладку можно закрыть.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={print} className={`${link} bg-[#FFC400]`}>Печатать ещё раз</button>
            <a href={fileUrl} target="_blank" rel="noopener" className={`${link} bg-white`}>Открыть PDF</a>
          </div>
          <iframe ref={frame} src={state.pdf} onLoad={onFrameLoad} title="Бланк для печати" className="min-h-[60vh] w-full flex-1 rounded-xl border border-[#D9D0BF] bg-white" />
        </>
      )}
      {state.step === "manual" && (
        <>
          <p className="text-sm text-[#5C564E]">На телефоне печать запускается из самого файла: откройте бланк, затем «Поделиться» → «Напечатать».</p>
          <a href={fileUrl} className={`${link} bg-[#FFC400]`}>Открыть бланк</a>
        </>
      )}
    </main>
  );
}
