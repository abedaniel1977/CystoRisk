// CystoRisk – lógica clínica pura (sem DOM). Cada função cita sua fonte.
// Dados ausentes: todo item clínico tem três estados – true (presente), false (ausente) e
// null (não avaliado). Nada que não foi avaliado é tratado como normal: os escores devolvem
// limites (min/max) e só dão uma classificação quando ela não depende do que falta.

export const APP_VERSION = "0.3.0-beta";
export const APP_DATE = "2026-12-13";

/** Módulo de risco oncológico: desligado por padrão. Liga só com ?onco=1 na URL (pré-visualização). */
export const ONCO_MODULE_DEFAULT = false;

const known = (v) => v !== null && v !== undefined && !(typeof v === "number" && Number.isNaN(v));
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

/** Idade em anos completos a partir da data de nascimento ("AAAA-MM-DD"). Retorna null se inválida ou futura. */
export function ageFromBirthDate(birth, today = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth || "");
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  let age = today.getFullYear() - y;
  if (today.getMonth() < mo - 1 || (today.getMonth() === mo - 1 && today.getDate() < d)) age--;
  return age >= 0 && age <= 130 ? age : null;
}

/** Dias entre uma data "AAAA-MM-DD" e hoje (positivo = no passado). */
export function daysSince(iso, today = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return null;
  const a = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((b - a) / 86400000);
}

// Soma com limites: itens ausentes contam 0 no mínimo e o valor máximo no máximo.
function boundedSum(items, maxes) {
  let min = 0, max = 0; const missing = [];
  for (const [k, top] of Object.entries(maxes)) {
    const v = items[k];
    if (known(v)) { min += v; max += v; } else { max += top; missing.push(k); }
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
 *  Função renal em três faixas: ≥ 60 favorável; 40–59 zona cinzenta (considerar ClCr medido e avaliação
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


// ---------------------------------------------------------------------------------------------
// Módulo de risco oncológico (beta). Três dimensões independentes – cirúrgica, oncológica e
// competitiva – sem escore combinado. Só o COBRA é calculado aqui: é o único com pontos publicados
// e verificáveis. Williams 2017 (pré-op) e Bochner/IBCNC 2006 (pós-op) não publicam a sobrevida
// basal nem os pontos em forma utilizável: o app só abre a calculadora oficial e registra o resultado.

/** Estádio patológico T aceito pelo módulo (prefixo y é indicado pelo tratamento neoadjuvante). */
export const PT_CODES = ["T0", "Ta", "Tis", "T1", "T2", "T3", "T4a", "T4b"];
const NMI = new Set(["T0", "Ta", "Tis", "T1"]);

/** Densidade linfonodal = linfonodos positivos / linfonodos retirados. null se inválida ou sem linfadenectomia. */
export function lymphNodeDensity(pos, removed) {
  if (!known(pos) || !known(removed) || !(removed > 0) || pos < 0 || pos > removed) return null;
  return pos / removed;
}

/** COBRA (Cancer of the Bladder Risk Assessment). Welty CJ et al. Cancer 2017;123:4574–82
 *  (doi 10.1002/cncr.30918). Mortalidade câncer-específica após cistectomia; 0–7 pontos; HR 1,61 por ponto
 *  (IC95% 1,56–1,65) na coorte de desenvolvimento (SEER 1988–2011). Pontos (conforme descritos em
 *  validações externas; tabela original não acessível em texto aberto):
 *  idade ≥ 80 = 1; pT ≤ T1 = 0, pT2 = 1, pT3–T4 = 3; densidade linfonodal 0 = 0, > 0–0,33 = 1,
 *  0,34–0,49 = 2, ≥ 0,50 = 3 (densidade arredondada a duas casas, como nas faixas publicadas). */
export function cobraAgePoints(age) { return !known(age) ? null : age >= 80 ? 1 : 0; }
export function cobraTPoints(pT) { return !PT_CODES.includes(pT) ? null : NMI.has(pT) ? 0 : pT === "T2" ? 1 : 3; }
export function cobraLndPoints(d) {
  if (!known(d) || d < 0 || d > 1) return null;
  const r = Math.round(d * 100) / 100;
  return d === 0 ? 0 : r <= 0.33 ? 1 : r < 0.5 ? 2 : 3;
}
/** Grupos simplificados: baixo 0–1, intermediário 2–4, alto 5–7. Muilwijk T et al. BJU Int 2020;126:704–14. */
export function cobraGroup(score) { return !known(score) ? null : score <= 1 ? "low" : score <= 4 ? "intermediate" : "high"; }
export function cobra({ age, pT, lnPos, lnRemoved }) {
  const parts = { age: cobraAgePoints(age), t: cobraTPoints(pT), lnd: null };
  if (lnPos === 0 && (lnRemoved == null || lnRemoved > 0)) parts.lnd = 0;
  else parts.lnd = cobraLndPoints(lymphNodeDensity(lnPos, lnRemoved));
  const s = boundedSum(parts, { age: 1, t: 3, lnd: 3 });
  const gMin = cobraGroup(s.min), gMax = cobraGroup(s.max);
  const noLnd = lnRemoved === 0; // sem linfadenectomia: COBRA não se aplica
  return { ...s, parts, score: s.complete ? s.min : null, group: noLnd ? null : gMin === gMax ? gMin : null, applicable: !noLnd };
}

/** Resposta patológica após neoadjuvância. Resposta completa = ypT0 N0; redução de estádio = ypT < T2 N0
 *  (definições usuais em ensaios de neoadjuvância, p.ex. Grossman HB et al. N Engl J Med 2003;349:859–66). */
export function pathResponse({ treated, pT, pN }) {
  if (treated !== true || !PT_CODES.includes(pT) || !known(pN)) return null;
  if (pN > 0) return "none";
  if (pT === "T0") return "complete";
  return NMI.has(pT) ? "downstaged" : "none";
}

/** Critério patológico de alto risco usado no ensaio CheckMate 274 (Bajorin DF et al. N Engl J Med
 *  2021;384:2102–14): após neoadjuvância ypT2–T4a ou ypN+; sem neoadjuvância pT3–T4a ou pN+.
 *  Serve para sinalizar discussão de tratamento adjuvante; não é indicação automática. */
export function highRiskPathology({ treated, pT, pN }) {
  if (!known(treated)) return null;
  const t = PT_CODES.includes(pT) ? pT : null;
  const n = known(pN) ? pN : null;
  if (n != null && n > 0) return true;
  if (t == null) return null;
  // pT4b não fazia parte do ensaio, mas é doença de risco ainda maior: também sinalizado.
  const tHigh = treated ? ["T2", "T3", "T4a", "T4b"].includes(t) : ["T3", "T4a", "T4b"].includes(t);
  if (tHigh) return true;
  return n == null ? null : false;
}

/** Percentual registrado de uma calculadora externa: 0–100, senão null. */
export function pct(v) { return known(v) && v >= 0 && v <= 100 ? v : null; }
