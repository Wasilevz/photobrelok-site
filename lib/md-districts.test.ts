import { test } from "node:test";
import assert from "node:assert/strict";
import { cityKind } from "./md-districts.ts";

test("райцентр узнаём в любом написании", () => {
  for (const c of ["Кишинёв", "кишинев ", "Chișinău", "chisinau", "Бельцы", "Bălți", "штефан водэ"]) assert.equal(cityKind(c), "center", c);
});
test("начало названия райцентра — ещё неизвестно, район не показываем", () => {
  for (const c of ["", "Киш", "chi"]) assert.equal(cityKind(c), "maybe", c);
});
test("село и регион: район нужен", () => {
  for (const c of ["Василеуць", "Vasileuți", "АТО Гагаузия", "Левобережье Днестра"]) assert.equal(cityKind(c), "other", c);
});
