import test from "node:test";
import assert from "node:assert/strict";
import * as S from "../js/scores.js";

test("Cockcroft-Gault: homem 77a, 72 kg, Cr 1,1 ≈ 57", () => {
  assert.equal(Math.round(S.cockcroftGault({ age: 77, weightKg: 72, creatinine: 1.1, female: false })), 57);
  assert.equal(Math.round(S.cockcroftGault({ age: 77, weightKg: 72, creatinine: 1.1, female: true })), 49);
  assert.equal(S.cockcroftGault({ age: 77, weightKg: null, creatinine: 1.1 }), null);
});
test("G8 pontos automáticos", () => {
  assert.deepEqual([S.g8AgePoints(79), S.g8AgePoints(80), S.g8AgePoints(85), S.g8AgePoints(86)], [2, 1, 1, 0]);
  assert.equal(S.g8AgePoints(null), null);
  assert.deepEqual([18.9, 19, 21, 23].map(S.bmiPoints), [0, 1, 2, 3]);
});
test("G8 ≤ 14 vulnerável", () => {
  assert.equal(S.g8({ A: 2, B: 3, C: 2, E: 2, F: 3, H: 1, P: 2, ageItem: 2 }).total, 17);
  assert.equal(S.g8({ A: 2, B: 2, C: 2, E: 2, F: 3, H: 0, P: 2, ageItem: 1 }).vulnerable, true);
  assert.equal(S.g8({ A: 2, B: 3, C: 2, E: 2, F: 3, H: 1, P: 0.5, ageItem: 2 }).total, 15.5);
});
test("G8 com itens não avaliados: não presume normalidade", () => {
  const r = S.g8({ A: 2, B: 1, C: null, E: 2, F: 3, H: 1, P: 2, ageItem: 2 });
  assert.equal(r.total, null); assert.equal(r.complete, false); assert.deepEqual(r.missing, ["C"]);
  assert.equal(r.vulnerable, null); // 13–15: depende do item C
  // Mesmo incompleto, já é vulnerável se o máximo possível ≤ 14
  assert.equal(S.g8({ A: 0, B: 0, C: null, E: 2, F: 3, H: 0, P: 0, ageItem: 2 }).vulnerable, true);
  assert.equal(S.g8({}).vulnerable, null);
});
test("MNA-SF faixas e dados ausentes", () => {
  assert.equal(S.mnaSF({ A: 2, B: 3, C: 2, D: 2, E: 2, F: 3 }).status, "normal");
  assert.equal(S.mnaSF({ A: 1, B: 1, C: 2, D: 2, E: 2, F: 3 }).status, "risk");
  assert.equal(S.mnaSF({ A: 0, B: 0, C: 2, D: 0, E: 2, F: 3 }).status, "malnourished");
  assert.equal(S.mnaSF({ A: 1, B: 3, C: 2, D: null, E: 2, F: 3 }).status, null); // 11–13: depende do item D
});
test("MNA-SF: faixa definida mesmo sem um item quando os limites concordam", () => {
  // A+B+C+E+F = 12 → total 12–14 → normal com D ausente
  const r = S.mnaSF({ A: 2, B: 3, C: 2, D: null, E: 2, F: 3 });
  assert.equal(r.min, 12); assert.equal(r.max, 14); assert.equal(r.status, "normal"); assert.equal(r.total, null);
});
test("Psoas: exige os dois lados", () => {
  const r = S.psoasIndex({ rightCm2: 8.1, leftCm2: 8.6, heightM: 1.7, female: false });
  assert.equal(r.pmi.toFixed(2), "5.78"); assert.equal(r.low, true);
  assert.equal(S.psoasIndex({ rightCm2: 6, leftCm2: 6, heightM: 1.6, female: true }).low, false);
  assert.equal(S.psoasIndex({ rightCm2: 12, leftCm2: null, heightM: 1.7, female: false }), null);
  assert.equal(S.psoasIndex({ rightCm2: 0, leftCm2: 9, heightM: 1.7, female: false }), null);
});
test("AA-CCI sem contar o câncer de bexiga", () => {
  const r = S.ageAdjustedCharlson(77, ["mi", "copd", "dm"]);
  assert.equal(r.total, 6); assert.equal(r.agePts, 3); assert.equal(r.complete, true);
  assert.equal(S.ageAdjustedCharlson(65, []).total, 2);
});
test("AA-CCI hierárquico: sem dupla pontuação", () => {
  assert.equal(S.ageAdjustedCharlson(40, ["dm", "dmEndOrgan"]).total, 2);
  assert.equal(S.ageAdjustedCharlson(40, ["mildLiver", "severeLiver"]).total, 3);
  assert.equal(S.ageAdjustedCharlson(40, ["otherTumor", "metastatic"]).total, 6);
  assert.deepEqual(S.ageAdjustedCharlson(40, ["dm", "dmEndOrgan"]).superseded, ["dm"]);
});
test("AA-CCI com comorbidades não avaliadas devolve limites", () => {
  const st = Object.fromEntries(S.CHARLSON_ITEMS.map(([k]) => [k, false]));
  st.copd = null;
  const r = S.ageAdjustedCharlson(77, st);
  assert.equal(r.total, null); assert.equal(r.min, 3); assert.equal(r.max, 4); assert.deepEqual(r.missing, ["copd"]);
  // Leve não avaliado não importa se o grave está presente
  const st2 = { ...st, copd: false, dm: null, dmEndOrgan: true };
  assert.equal(S.ageAdjustedCharlson(77, st2).total, 5);
  assert.equal(S.ageAdjustedCharlson(null, ["mi"]).complete, false);
});
test("Cisplatina: Galsky, zona cinzenta e dados ausentes", () => {
  const ok = { hearingLoss: false, neuropathy: false, heartFailure: false };
  assert.equal(S.cisplatinEligibility({ ecog: 1, crcl: 60, ...ok }).status, "eligible");
  assert.equal(S.cisplatinEligibility({ ecog: 1, crcl: 57, ...ok }).status, "borderline");
  assert.equal(S.cisplatinEligibility({ ecog: 1, crcl: 57, ...ok }).eligible, false);
  assert.equal(S.cisplatinEligibility({ ecog: 1, crcl: 39, ...ok }).status, "ineligible");
  assert.equal(S.cisplatinEligibility({ ecog: 2, crcl: 80, ...ok }).status, "ineligible");
  // Sem clearance: nunca "elegível"
  const noCl = S.cisplatinEligibility({ ecog: 1, crcl: null, ...ok });
  assert.equal(noCl.status, "incomplete"); assert.equal(noCl.eligible, null); assert.deepEqual(noCl.missing, ["crcl"]);
  // Critério não avaliado = incompleto, não ausente
  assert.equal(S.cisplatinEligibility({ ecog: 1, crcl: 80 }).status, "incomplete");
  // Um critério presente basta para inelegível, mesmo com outros pendentes
  assert.equal(S.cisplatinEligibility({ ecog: 1, crcl: null, hearingLoss: true }).status, "ineligible");
  assert.deepEqual([65, 59, 40, 39.9].map(S.renalZone), ["ok", "grey", "grey", "low"]);
});
test("CABEM faixas do artigo (sobreposição em 2 e 4)", () => {
  const base = { ecog: 1, asa: 2, aaCci: 2, age: 65, mnaSf: 12, nodePositive: false };
  assert.equal(S.cabem(base).band, "intestinal");
  assert.equal(S.cabem({ ...base, asa: 3, age: 77 }).band, "overlapLow");
  assert.equal(S.cabem({ ...base, asa: 3, age: 77, aaCci: 6 }).band, "ureterostomy");
  assert.equal(S.cabem({ ...base, asa: 3, age: 77, aaCci: 6, ecog: 2 }).band, "overlapHigh");
  assert.equal(S.cabem({ ...base, asa: 3, age: 77, aaCci: 6, ecog: 2, nodePositive: true }).band, "highRisk");
});
test("CABEM: idade > 75 (texto do artigo)", () => {
  const base = { ecog: 1, asa: 2, aaCci: 2, mnaSf: 12, nodePositive: false };
  assert.equal(S.cabem({ ...base, age: 75 }).criteria.age, false);
  assert.equal(S.cabem({ ...base, age: 76 }).criteria.age, true);
});
test("CABEM incompleto: sem faixa, com limites; resolve por limites quando possível", () => {
  const r = S.cabem({ ecog: 1, asa: null, aaCci: 2, age: 65, mnaSf: 12, nodePositive: false });
  assert.equal(r.score, null); assert.equal(r.band, null); assert.equal(r.min, 0); assert.equal(r.max, 1);
  const r2 = S.cabem({ ecog: 1, asa: 2, aaCci: null, aaCciMin: 5, aaCciMax: 7, age: 65, mnaSf: null, mnaMin: 12, mnaMax: 14, nodePositive: false });
  assert.equal(r2.criteria.aaCci, true); assert.equal(r2.criteria.mna, false); assert.equal(r2.score, 1);
});
test("Uretra: só tumor invasivo bloqueia neobexiga", () => {
  assert.equal(S.urethraStatus("inv"), "blocked");
  assert.equal(S.urethraStatus("str"), "frozen");
  assert.equal(S.urethraStatus("neck"), "frozen");
  assert.equal(S.urethraStatus("0"), "free");
  assert.equal(S.urethraStatus(""), null);
});
test("Sugestão de derivação", () => {
  const b = { cabemScore: 1, absoluteContra: false, relativeContra: false, neobladderReqsMet: true, urethraBlocked: false };
  assert.equal(S.diversionSuggestion(b).key, "neobladder");
  assert.equal(S.diversionSuggestion({ ...b, urethraBlocked: true }).key, "conduit");
  assert.equal(S.diversionSuggestion({ ...b, absoluteContra: true }).key, "conduit");
  assert.equal(S.diversionSuggestion({ ...b, neobladderReqsMet: false }).reason, "reqs");
  // Contraindicações ou requisitos não avaliados: nunca sugere neobexiga
  assert.equal(S.diversionSuggestion({ ...b, absoluteContra: null }).reason, "pending");
  assert.equal(S.diversionSuggestion({ ...b, neobladderReqsMet: null }).reason, "pending");
  const two = S.diversionSuggestion({ ...b, cabemScore: 2 });
  assert.equal(two.key, "neobladder"); assert.equal(two.overlap, true);
  assert.equal(S.diversionSuggestion({ ...b, cabemScore: 3 }).key, "ureterostomy");
  assert.equal(S.diversionSuggestion({ ...b, cabemScore: 4 }).key, "overlapHigh");
  assert.equal(S.diversionSuggestion({ ...b, cabemScore: 6 }).key, "highRisk");
  assert.equal(S.diversionSuggestion({ ...b, cabemScore: null }).key, "incomplete");
});
test("Hemoglobina, CFS e preensão", () => {
  assert.equal(S.anemia(12.5, false).anemic, true);
  assert.equal(S.anemia(12.5, true).anemic, false);
  assert.equal(S.anemia(null, true), null);
  assert.deepEqual([3, 4, 5, 7, null].map(S.cfsBand), ["fit", "vulnerable", "frail", "severe", null]);
  assert.equal(S.lowGrip(26, false), true); assert.equal(S.lowGrip(17, true), false);
});
test("Plano de pré-habilitação", () => {
  assert.deepEqual(S.prehabPlan({ g8Vulnerable: true, mnaStatus: "risk", lowMuscle: true }), ["geriatric", "nutrition", "multimodal", "physio"]);
  assert.deepEqual(S.prehabPlan({ smoker: true, anemia: true, stoma: true }), ["anemia", "smoking", "stoma"]);
  assert.deepEqual(S.prehabPlan({ g8Vulnerable: null, mnaStatus: null }), []);
});
test("Idade a partir da data de nascimento", () => {
  const ref = new Date(2026, 10, 26); // 26/11/2026
  assert.equal(S.ageFromBirthDate("1949-11-26", ref), 77); // aniversário hoje
  assert.equal(S.ageFromBirthDate("1949-11-27", ref), 76); // amanhã
  assert.equal(S.ageFromBirthDate("1952-02-29", ref), 74);
  assert.equal(S.ageFromBirthDate("2027-01-01", ref), null); // futuro
  assert.equal(S.ageFromBirthDate("1950-02-30", ref), null); // data inexistente
  assert.equal(S.ageFromBirthDate("", ref), null);
  assert.equal(S.daysSince("2026-11-20", ref), 6);
});

// ---------- Módulo oncológico (beta) ----------
test("COBRA: pontos por componente (Welty 2017)", () => {
  assert.deepEqual([79, 80, null].map(S.cobraAgePoints), [0, 1, null]);
  assert.deepEqual(["T0", "Ta", "Tis", "T1", "T2", "T3", "T4a", "T4b", "x"].map(S.cobraTPoints), [0, 0, 0, 0, 1, 3, 3, 3, null]);
  assert.deepEqual([0, 0.1, 1 / 3, 0.34, 0.4, 0.49, 0.5, 1].map(S.cobraLndPoints), [0, 1, 1, 2, 2, 2, 3, 3]);
  assert.equal(S.lymphNodeDensity(2, 0), null);
  assert.equal(S.lymphNodeDensity(5, 4), null);
  assert.equal(S.lymphNodeDensity(3, 12), 0.25);
});
test("COBRA: total 0–7 e grupos simplificados (Muilwijk 2020)", () => {
  assert.equal(S.cobra({ age: 82, pT: "T3", lnPos: 6, lnRemoved: 10 }).score, 7);
  const r = S.cobra({ age: 70, pT: "T2", lnPos: 0, lnRemoved: 15 });
  assert.equal(r.score, 1); assert.equal(r.group, "low");
  assert.equal(S.cobra({ age: 70, pT: "T3", lnPos: 1, lnRemoved: 20 }).group, "intermediate"); // 0+3+1 = 4
  assert.equal(S.cobra({ age: 81, pT: "T4a", lnPos: 1, lnRemoved: 20 }).group, "high"); // 1+3+1 = 5
  assert.deepEqual([0, 1, 2, 4, 5, 7].map(S.cobraGroup), ["low", "low", "intermediate", "intermediate", "high", "high"]);
});
test("COBRA: dados ausentes dão faixa, nunca presumem normal", () => {
  const r = S.cobra({ age: 70, pT: "T2", lnPos: null, lnRemoved: 12 });
  assert.equal(r.score, null); assert.equal(r.min, 1); assert.equal(r.max, 4); assert.deepEqual(r.missing, ["lnd"]);
  assert.equal(r.group, null); // 1–4: baixo ou intermediário
  const r2 = S.cobra({ age: null, pT: "T3", lnPos: 0, lnRemoved: null });
  assert.equal(r2.min, 3); assert.equal(r2.max, 4); assert.equal(r2.group, "intermediate");
  assert.equal(S.cobra({}).max, 7);
  assert.equal(S.cobra({ age: 70, pT: "T2", lnPos: 0, lnRemoved: 0 }).applicable, false);
});
test("Resposta patológica após neoadjuvância", () => {
  assert.equal(S.pathResponse({ treated: true, pT: "T0", pN: 0 }), "complete");
  assert.equal(S.pathResponse({ treated: true, pT: "Tis", pN: 0 }), "downstaged");
  assert.equal(S.pathResponse({ treated: true, pT: "T0", pN: 1 }), "none");
  assert.equal(S.pathResponse({ treated: true, pT: "T2", pN: 0 }), "none");
  assert.equal(S.pathResponse({ treated: false, pT: "T0", pN: 0 }), null);
  assert.equal(S.pathResponse({ treated: true, pT: "T0", pN: null }), null);
});
test("Critério patológico de alto risco (CheckMate 274)", () => {
  assert.equal(S.highRiskPathology({ treated: true, pT: "T2", pN: 0 }), true);
  assert.equal(S.highRiskPathology({ treated: false, pT: "T2", pN: 0 }), false);
  assert.equal(S.highRiskPathology({ treated: false, pT: "T3", pN: null }), true);
  assert.equal(S.highRiskPathology({ treated: false, pT: "T1", pN: 1 }), true);
  assert.equal(S.highRiskPathology({ treated: false, pT: "T1", pN: null }), null);
  assert.equal(S.highRiskPathology({ treated: null, pT: "T3", pN: 0 }), null);
});
test("Percentual registrado", () => {
  assert.deepEqual([-1, 0, 55.5, 100, 101, null].map(S.pct), [null, 0, 55.5, 100, null, null]);
});
