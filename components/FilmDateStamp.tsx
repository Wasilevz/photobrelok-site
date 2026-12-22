"use client";

import { useSyncExternalStore } from "react";

// Семисегментные цифры, как у даты, которую плёночные мыльницы впечатывали в кадр
const DIGIT_SEGMENTS = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
const SEGMENT_PATHS: Record<string, string> = {
  a: "M2 1h8",
  b: "M11 2v7",
  c: "M11 11v7",
  d: "M2 19h8",
  e: "M1 11v7",
  f: "M1 2v7",
  g: "M2 10h8",
};

/** Сегодняшняя дата в виде «'26 12 22» */
function todayStamp() {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `'${two(now.getFullYear() % 100)} ${two(now.getMonth() + 1)} ${two(now.getDate())}`;
}

const subscribe = () => () => {};

/** Страница собирается заранее, поэтому дата появляется только в браузере */
export default function FilmDateStamp() {
  const text = useSyncExternalStore(subscribe, todayStamp, () => null);
  if (!text) return null;

  const paths: { x: number; d: string }[] = [];
  let x = 0;
  for (const char of text) {
    if (char === " ") {
      x += 9;
    } else if (char === "'") {
      paths.push({ x, d: "M2 1v5" });
      x += 6;
    } else {
      for (const segment of DIGIT_SEGMENTS[Number(char)]) paths.push({ x, d: SEGMENT_PATHS[segment] });
      x += 16;
    }
  }

  return (
    <svg className="film-date" viewBox={`-2 -2 ${x} 24`} aria-hidden="true">
      {paths.map((path, i) => (
        <path key={i} d={path.d} transform={`translate(${path.x} 0)`} />
      ))}
    </svg>
  );
}
