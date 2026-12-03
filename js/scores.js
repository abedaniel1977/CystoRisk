// CystoRisk – lógica clínica pura (sem DOM). Cada função cita sua fonte.
// Dados ausentes: todo item clínico tem três estados – true (presente), false (ausente) e
// null (não avaliado). Nada que não foi avaliado é tratado como normal: os escores devolvem
// limites (min/max) e só dão uma classificação quando ela não depende do que falta.

export const APP_VERSION = "0.2.0";
export const APP_DATE = "2026-11-30";

const known = Number.isFinite;
/** Normaliza um item de três estados: true, false ou null (não avaliado). */
export const tri = (v) => (v === true ? true : v === false ? false : null);

/** IMC (kg/m²). */
export function bmi(weightKg, heightM) {
  if (!(weightKg > 0) || !(heightM > 0)) return null;
  return weightKg / (heightM * heightM);
}

/** Clearance de creatinina, Cockcroft DW, Gault MH. Nephron 1976;16:31–41. */
export function cockcroftGault({ age, weightKg, creatinine, female }) {
  if (!(age > 0) || !(weightKg > 0) || !(creatinine > 0)) return null;
  return ((140 - age) * weightKg) / (72 * creatinine) * (female ? 0.85 : 1);
}

function calendarDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return [y, mo, d];
}

/** Idade em anos completos a partir da data de nascimento ("AAAA-MM-DD"). Retorna null se inválida ou futura. */
export function ageFromBirthDate(birth, today = new Date()) {
  const date = calendarDate(birth);
  if (!date) return null;
  const [y, mo, d] = date;
  let age = today.getFullYear() - y;
  if (today.getMonth() < mo - 1 || (today.getMonth() === mo - 1 && today.getDate() < d)) age--;
  return age >= 0 && age <= 130 ? age : null;
}

/** Dias entre uma data "AAAA-MM-DD" e hoje (positivo = no passado). */
export function daysSince(iso, today = new Date()) {
  const date = calendarDate(iso);
  if (!date) return null;
  const [y, mo, d] = date;
  const a = Date.UTC(y, mo - 1, d);
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((b - a) / 86400000);
}

// Soma com limites: itens ausentes contam 0 no mínimo e o valor máximo no máximo.
function boundedSum(items, maxes) {
  let min = 0, max = 0; const missing = [];
  for (const [k, top] of Object.entries(maxes)) {
    const v = items[k];
    if (known(v) && v >= 0 && v <= top) { min += v; max += v; } else { max += top; missing.push(k); }
  }
  return { min, max, missing, complete: missing.length === 0 };
}

/** Pontos automáticos do G8 a partir da idade e do IMC. Bellera CA et al. Ann Oncol 2012;23:2166–72. */
export function g8AgePoints(age) { return !known(age) ? null : age > 85 ? 0 : age >= 80 ? 1 : 2; }
export function bmiPoints(b) { return b == null ? null : b < 19 ? 0 : b < 21 ? 1 : b < 23 ? 2 : 3; }

/** G8: soma de 8 itens (0–17). ≤ 14 = vulnerável. Itens não avaliados = null. */
export const G8_MAX = { A: 2, B: 3, C: 2, E: 2, F: 3, H: 1, P: 2, ageItem: 2 };
export function g8(items) {
  const s = boundedSum(items, G8_MAX);
  const vulnerable = s.max <= 14 ? true : s.min > 14 ? false : null;
  return { ...s, total: s.complete ? s.min : null, vulnerable };
}

/** MNA-SF: Kaiser MJ et al. J Nutr Health Aging 2009;13:782–8. 12–14 normal, 8–11 risco, 0–7 desnutrido. */
export const MNA_MAX = { A: 2, B: 3, C: 2, D: 2, E: 2, F: 3 };
export const mnaBand = (n) => (n >= 12 ? "normal" : n >= 8 ? "risk" : "malnourished");
export function mnaSF(items) {
  const s = boundedSum(items, MNA_MAX);
  const status = mnaBand(s.min) === mnaBand(s.max) ? mnaBand(s.min) : null;
  return { ...s, total: s.complete ? s.min : null, status };
}

/** Índice de massa do psoas em L3. Cortes padrão: Hamaguchi Y et al. Nutrition 2016;32:1200–5
 *  (população japonesa; não validados na população brasileira). Exige os DOIS psoas. */
export const PSOAS_CUTOFFS_HAMAGUCHI = { male: 6.36, female: 3.92 };
export function psoasIndex({ rightCm2, leftCm2, heightM, female, cutoffs = PSOAS_CUTOFFS_HAMAGUCHI }) {
  if (!(rightCm2 > 0) || !(leftCm2 > 0) || !(heightM > 0)) return null;
  const pmi = (rightCm2 + leftCm2) / (heightM * heightM);
  const cutoff = female ? cutoffs.female : cutoffs.male;
  if (!(cutoff > 0)) return null;
  return { pmi, cutoff, low: pmi < cutoff };
}

/** Anemia pela definição da OMS: Hb < 13 g/dL (homens) ou < 12 g/dL (mulheres). */
export function anemia(hb, female) {
  if (!(hb > 0)) return null;
  const cutoff = female ? 12 : 13;
  return { anemic: hb < cutoff, cutoff, severe: hb < 8 };
}

/** Clinical Frailty Scale (Rockwood K et al. CMAJ 2005;173:489–95; versão 2.0, 2020). 1–9; ≥ 5 = frágil. */
export function cfsBand(cfs) {
  if (!known(cfs) || cfs < 1 || cfs > 9) return null;
  return cfs >= 7 ? "severe" : cfs >= 5 ? "frail" : cfs === 4 ? "vulnerable" : "fit";
}

/** Força de preensão palmar baixa, EWGSOP2 (Cruz-Jentoft AJ et al. Age Ageing 2019;48:16–31): < 27 kg H, < 16 kg M. */
export function lowGrip(kg, female) {
  if (!(kg > 0)) return null;
  return kg < (female ? 16 : 27);
}

/** Charlson ajustado por idade. Charlson ME et al. J Chronic Dis 1987;40:373–83; J Clin Epidemiol 1994;47:1245–51.
 *  O câncer de bexiga atual NÃO é contado (decisão clínica do autor do projeto).
 *  Condições hierárquicas não somam: a mais grave substitui a mais leve. */
export const CHARLSON_ITEMS = [
  ["mi", 1], ["chf", 1], ["pvd", 1], ["cvd", 1], ["dementia", 1], ["copd", 1], ["ctd", 1], ["ulcer", 1],
  ["mildLiver", 1], ["dm", 1], ["hemiplegia", 2], ["renal", 2], ["dmEndOrgan", 2], ["otherTumor", 2],
  ["severeLiver", 3], ["metastatic", 6], ["aids", 6],
];
export const CHARLSON_HIERARCHY = [["dm", "dmEndOrgan"], ["mildLiver", "severeLiver"], ["otherTumor", "metastatic"]];
export function charlsonAgePoints(age) { return !known(age) ? null : age >= 80 ? 4 : age >= 70 ? 3 : age >= 60 ? 2 : age >= 50 ? 1 : 0; }
/** status: objeto { chave: true | false | null } ou lista/Set das chaves presentes (as demais = ausentes). */
export function ageAdjustedCharlson(age, status) {
  let st = status;
  if (Array.isArray(status) || status instanceof Set) {
    const set = new Set(status); st = Object.fromEntries(CHARLSON_ITEMS.map(([k]) => [k, set.has(k)]));
  }
  const pts = Object.fromEntries(CHARLSON_ITEMS);
  const v = (k) => tri(st?.[k]);
  const paired = new Set(CHARLSON_HIERARCHY.flat());
  let min = 0, max = 0; const missing = []; const superseded = [];
  for (const [k, p] of CHARLSON_ITEMS) {
    if (paired.has(k)) continue;
    if (v(k) === true) { min += p; max += p; } else if (v(k) === null) { max += p; missing.push(k); }
  }
  for (const [mild, severe] of CHARLSON_HIERARCHY) {
    const m = v(mild), s = v(severe);
    const val = (mi, se) => (se ? pts[severe] : mi ? pts[mild] : 0);
    min += val(m === true, s === true); max += val(m !== false, s !== false);
    if (s === true && m === true) superseded.push(mild);
    if (s === null) missing.push(severe);
    if (m === null && s !== true) missing.push(mild);
  }
  const agePts = charlsonAgePoints(age);
  if (agePts == null) { max += 4; missing.unshift("age"); } else { min += agePts; max += agePts; }
  const complete = missing.length === 0;
  return { total: complete ? min : null, agePts, min, max, complete, missing, superseded };
}

/** Elegibilidade para cisplatina. Galsky MD et al. J Clin Oncol 2011;29:2432–8 (consenso para doença metastática).
 *  Função renal em três faixas: ≥ 60 favorável; 40 ≤ ClCr < 60 zona cinzenta (considerar ClCr medido e avaliação
 *  individualizada); < 40 limitação renal importante. */
export function renalZone(crcl) { return !known(crcl) ? null : crcl >= 60 ? "ok" : crcl >= 40 ? "grey" : "low"; }
export function cisplatinEligibility({ ecog, crcl, hearingLoss, neuropathy, heartFailure }) {
  const criteria = {
    ecog: known(ecog) ? ecog >= 2 : null,
    crcl: known(crcl) ? crcl < 60 : null,
    hearing: tri(hearingLoss),
    neuropathy: tri(neuropathy),
    heartFailure: tri(heartFailure),
  };
  const renal = renalZone(crcl);
  const missing = Object.entries(criteria).filter(([, x]) => x === null).map(([k]) => k);
  const otherBad = ["ecog", "hearing", "neuropathy", "heartFailure"].some((k) => criteria[k] === true);
  const status = otherBad || renal === "low" ? "ineligible" : missing.length ? "incomplete" : renal === "grey" ? "borderline" : "eligible";
  return { criteria, renal, missing, status, eligible: status === "eligible" ? true : status === "incomplete" ? null : false };
}

/** CABEM Score. Korkes F et al. JCO Glob Oncol 2021;7:1547–55 (Tabela 2, Fig 2).
 *  1 ponto por critério desfavorável. O artigo define faixas que se sobrepõem:
 *  até 2 pontos → cistectomia + derivação intestinal; 2 a 4 → cistectomia + ureterostomia cutânea;
 *  4 ou mais → alternativas de preservação vesical. Escores 2 e 4 são zonas de sobreposição.
 *  Idade: o texto do artigo diz "> 75 anos" (Métodos e Discussão). Ajuste CABEM_AGE_MIN se os autores confirmarem outro limite. */
export const CABEM_AGE_MIN = 76; // > 75 anos completos
// Critério de limiar com valor conhecido ou só com limites (min/max): decide quando os dois limites concordam.
function thresholdCrit(value, min, max, test) {
  if (known(value)) return test(value);
  if (!known(min) || !known(max)) return null;
  return test(min) === test(max) ? test(min) : null;
}
export function cabem({ ecog, asa, aaCci, aaCciMin, aaCciMax, age, mnaSf, mnaMin, mnaMax, nodePositive }) {
  const criteria = {
    ecog: known(ecog) ? ecog >= 2 : null,
    asa: known(asa) ? asa >= 3 : null,
    aaCci: thresholdCrit(aaCci, aaCciMin, aaCciMax, (x) => x >= 4),
    age: known(age) ? age >= CABEM_AGE_MIN : null,
    mna: thresholdCrit(mnaSf, mnaMin, mnaMax, (x) => x < 8),
    nodes: tri(nodePositive),
  };
  const vals = Object.values(criteria);
  const min = vals.filter((x) => x === true).length;
  const max = min + vals.filter((x) => x === null).length;
  const missing = Object.entries(criteria).filter(([, x]) => x === null).map(([k]) => k);
  const complete = missing.length === 0;
  const score = complete ? min : null;
  return { criteria, score, min, max, missing, complete, band: complete ? cabemBand(score) : null };
}
/** Faixa do CABEM: "intestinal" (0–1), "overlapLow" (2), "ureterostomy" (3), "overlapHigh" (4), "highRisk" (5–6). */
export function cabemBand(score) {
  return score <= 1 ? "intestinal" : score === 2 ? "overlapLow" : score === 3 ? "ureterostomy" : score === 4 ? "overlapHigh" : "highRisk";
}

/** Situação da uretra para neobexiga (EAU MIBC; Hautmann RE et al. Eur Urol 2013;63:67–80).
 *  Só tumor invasivo na uretra ou margem uretral positiva contraindica a neobexiga. Estroma prostático e colo
 *  vesical são fatores de risco de recidiva uretral: exigem congelamento uretral negativo e discussão. */
export function urethraStatus(code) {
  if (code === "inv") return "blocked";
  if (code === "str" || code === "neck" || code === "muc") return "frozen";
  if (code === "0") return "free";
  return null;
}

/** Sugestão integrada de derivação.
 *  absoluteContra / neobladderReqsMet: true, false ou null (não avaliado). */
export function diversionSuggestion({ cabemScore, absoluteContra, relativeContra, neobladderReqsMet, urethraBlocked }) {
  if (!known(cabemScore)) return { key: "incomplete" };
  const band = cabemBand(cabemScore);
  if (band === "highRisk") return { key: "highRisk", band };
  if (band === "overlapHigh") return { key: "overlapHigh", band };
  if (band === "ureterostomy") return { key: "ureterostomy", band };
  // 0–2 pontos: derivação intestinal (no escore 2, ureterostomia continua sendo opção).
  let bowel;
  if (absoluteContra === true) bowel = { key: "conduit", reason: "absolute" };
  else if (urethraBlocked) bowel = { key: "conduit", reason: "urethra" };
  else if (absoluteContra === false && neobladderReqsMet === true) bowel = { key: "neobladder", relative: relativeContra === true };
  else if (absoluteContra === null || neobladderReqsMet === null) bowel = { key: "conduit", reason: "pending" };
  else bowel = { key: "conduit", reason: "reqs" };
  return { ...bowel, band, overlap: band === "overlapLow" };
}

/** Recomendações automáticas de otimização pré-operatória (pré-habilitação).
 *  EAU MIBC 2026 (fragilidade e avaliação geriátrica); AUA/ASCO/SUO 2024 (nutrição); ERAS Society 2013.
 *  Entrada: achados já calculados. Saída: lista de chaves, em ordem de prioridade. */
export function prehabPlan(f) {
  const out = [];
  if (f.g8Vulnerable === true) out.push("geriatric");
  if (f.mnaStatus === "risk" || f.mnaStatus === "malnourished" || f.albuminLow === true) out.push("nutrition");
  if (f.frail === true || (f.g8Vulnerable === true && (f.lowMuscle === true || f.mnaStatus === "malnourished"))) out.push("multimodal");
  if (f.lowMuscle === true || f.lowGrip === true) out.push("physio");
  if (f.anemia === true) out.push("anemia");
  if (f.smoker === true) out.push("smoking");
  if (f.cardiac === true) out.push("cardio");
  if (f.immuneTox === true) out.push("endocrine");
  if (f.neuropathy === true) out.push("falls");
  if (f.stoma === true) out.push("stoma");
  if (f.supportLacking === true) out.push("social");
  if (f.preferenceUnknown === true) out.push("shared");
  return out;
}
