import { test } from "node:test";
import assert from "node:assert/strict";
import { isDistrictCenter } from "./md-districts.ts";

test("райцентр узнаём в любом написании", () => {
  for (const c of ["Кишинёв", "кишинев ", "Chișinău", "chisinau", "Бельцы", "Bălți", "штефан водэ"]) assert.equal(isDistrictCenter(c), true, c);
});
test("сёла, начало слова и регионы — не райцентры", () => {
  for (const c of ["", "Киш", "Василеуць", "Vasileuți", "АТО Гагаузия", "Левобережье Днестра"]) assert.equal(isDistrictCenter(c), false, c);
});
