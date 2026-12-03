import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeT, STRINGS } from "../js/i18n.js";

test("pt, en e es têm as mesmas chaves", () => {
  const pt = Object.keys(STRINGS.pt).sort();
  for (const l of ["en", "es"]) assert.deepEqual(Object.keys(STRINGS[l]).sort(), pt, l);
});
test("toda chave data-i18n do HTML existe", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const [, k] of html.matchAll(/data-i18n="([^"]+)"/g)) assert.ok(k in STRINGS.pt, k);
});

test("traduções preservam parâmetros e interpolam a conclusão renal", () => {
  const parameters = (text) => [...text.matchAll(/\{\w+\}/g)].map(([parameter]) => parameter).sort();
  for (const [key, text] of Object.entries(STRINGS.pt)) {
    for (const language of ["en", "es"]) {
      assert.deepEqual(parameters(STRINGS[language][key]), parameters(text), `${language}: ${key}`);
    }
  }
  for (const language of Object.keys(STRINGS)) {
    assert.match(makeT(language)("cCis_borderline", { x: "59.5" }), /59\.5/);
  }
});

test("as legendas renais mostram o mesmo limite superior exclusivo", () => {
  for (const language of Object.keys(STRINGS)) {
    const t = makeT(language);
    const range = t("renalGreyRange");
    assert.match(range, /^40 ≤ (ClCr|CrCl) < 60$/);
    for (const key of ["renal_grey", "renalShort_grey", "cis_borderline"]) {
      assert.ok(t(key).includes(range), `${language}: ${key}`);
    }
  }
});
