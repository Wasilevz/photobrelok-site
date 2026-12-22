import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { DEFAULT_PRINT, type Sender, formData } from "./data.ts";
import { buildBlankPdf } from "./pdf.ts";

const sender: Sender = {
  name: "Ion Scutaru", street: "bd. Dacia, 8", locality: "MD-2060, CHIȘINĂU", phone: "022 123 456",
  payout: "address", idnp: "", iban: "", parcelType: "pachet", declareValue: true,
};
const order = {
  code: "ABC234", name: "Мария Чебан", phone: "+37368866772", method: "posta" as const, postalCode: "MD-3100",
  city: "Bălți", district: "Bălți", street: "str. Decebal, 25", qty: 1, urgent: false, price: null, paid: false,
};

test("PDF для печати: страница размером с бланк и масштаб 100 %, без подгонки под лист", async () => {
  for (const kind of ["ramburs", "tfp3"] as const) {
    const doc = await PDFDocument.load(await buildBlankPdf([formData(order, sender)], sender, kind, DEFAULT_PRINT[kind]));
    const { width, height } = doc.getPage(0).getSize();
    assert.equal(doc.getPageCount(), 1);
    assert.ok(Math.abs((width * 25.4) / 72 - DEFAULT_PRINT[kind].w) < 0.01);
    assert.ok(Math.abs((height * 25.4) / 72 - DEFAULT_PRINT[kind].h) < 0.01);
    assert.equal(doc.catalog.getViewerPreferences()?.getPrintScaling(), "None");
  }
});
