// CystoRisk – formulário, composição dos resultados e apresentação.
// Regra de segurança: nada que não foi preenchido é tratado como normal. Campos vazios = "não avaliado".
import * as S from "./scores.js";
import { LANGS, makeT } from "./i18n.js";
import { readNumber, roundWithinBand, roundWithCutoff } from "./fields.js";

const $ = (id) => document.getElementById(id);
let lang = "pt";
let t = makeT(lang);
const positiveFields = new Set(["wt", "ht", "cr", "hb", "pr", "pl", "cm", "cf"]);
function markInvalid(field, invalid) {
  const id = field.id + "-error";
  let message = $(id);
  if (invalid) {
    field.setAttribute("aria-invalid", "true");
    field.setAttribute("aria-describedby", id);
    if (!message) {
      message = document.createElement("span");
      message.id = id;
      message.className = "field-error";
      field.after(message);
    }
    message.textContent = t("invalidValue");
  } else if (message) {
    field.removeAttribute("aria-invalid");
    field.removeAttribute("aria-describedby");
    message.remove();
  }
}
function numberField(id) {
  const field = $(id);
  const result = readNumber(field, positiveFields.has(id));
  markInvalid(field, result.invalid);
  return result;
}
const num = (id) => numberField(id).value;
const sel = (id) => { const v = $(id).value; return v === "" ? null : v; };
const selNum = (id) => { const v = sel(id); return v == null ? null : +v; };
const triVal = (id) => { const e = $(id); if (!e || e.value === "") return null; return e.value === "1"; };
const localDecimal = (value) => lang === "en" ? String(value) : String(value).replace(".", ",");
const fmt = (n, digits) => localDecimal(n.toFixed(digits));
const fmtN = (n) => (Number.isInteger(n) ? String(n) : fmt(n, 1));
const dec = ({ value, raw }, suffix = "") => value == null ? "–" : localDecimal(raw) + suffix;
const fmtClearance = (value) => value == null ? "–" : localDecimal(roundWithinBand(value, 0, S.renalZone));
function setPill(el, cls, txt) { el.className = "pill " + cls; el.textContent = txt; }
const optText = (id) => { const s = $(id); return s.value === "" ? t("notAssessed") : s.options[s.selectedIndex].text; };
const joinList = (xs) => (xs.length <= 1 ? xs.join("") : xs.slice(0, -1).join(", ") + " " + t("and") + " " + xs[xs.length - 1]);
const noParen = (s) => s.replace(/ \([^)]*\)$/, "");
const lc1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const fmtDate = (iso) => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return lang === "en" ? iso : `${d}/${m}/${y}`; };
function dateValue(id) {
  const field = $(id);
  const valid = field.validity.valid;
  markInvalid(field, !valid);
  return valid ? field.value : "";
}
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// ---------- Estrutura dinâmica ----------
// G8: nenhum item vem pré-marcado; F (IMC) e idade são automáticos.
const G8 = [
  { id: "A", opts: [0, 1, 2] },
  { id: "B", opts: [0, 1, 2, 3] },
  { id: "C", opts: [0, 1, 2] },
  { id: "E", opts: [0, 1, 2] },
  { id: "F", auto: true, labels: ["< 19", "19 – < 21", "21 – < 23", "≥ 23"], opts: [0, 1, 2, 3] },
  { id: "H", opts: [0, 1], yesNo: true },
  { id: "P", opts: [0, 0.5, 1, 2], keys: ["g8P0", "g8P1", "g8P2", "g8P3"] },
  { id: "Age", auto: true, labels: ["> 85", "80 – 85", "< 80"], opts: [0, 1, 2] },
];
function buildG8() {
  const box = $("g8q"); box.innerHTML = "";
  for (const it of G8) {
    const w = document.createElement("div"); w.className = "q";
    const lab = document.createElement("label"); lab.htmlFor = "g8-" + it.id;
    const letter = document.createElement("span"); letter.className = "letter"; letter.textContent = it.id === "Age" ? "" : it.id;
    const txt = document.createElement("span"); txt.textContent = t(it.id === "Age" ? "g8Age" : "g8" + it.id);
    lab.append(letter, txt);
    if (it.auto) { const a = document.createElement("span"); a.className = "auto"; a.textContent = " · " + t("auto"); lab.append(a); }
    const s = document.createElement("select"); s.id = "g8-" + it.id; if (it.auto) s.disabled = true;
    s.add(new Option("–", ""));
    it.opts.forEach((v, i) => {
      const label = it.labels ? it.labels[i] : it.keys ? t(it.keys[i]) : it.yesNo ? t(i === 0 ? "yes" : "no") : t(`g8${it.id}${v}`);
      s.add(new Option(`${label} (${String(v).replace(".", lang === "en" ? "." : ",")})`, v));
    });
    w.append(lab, s); box.append(w);
  }
}

// Itens de três estados: "–" não avaliado, ausente/não, presente/sim.
const TRI = {
  cisq: { kind: "pres", items: [["cis-hear", "cisHearing"], ["cis-neur", "cisNeuro"], ["cis-hf", "cisHf"]] },
  cciq: { kind: "pres", items: S.CHARLSON_ITEMS.map(([k, p]) => ["cci-" + k, "cci_" + k, `(${p})`]) },
  dvAbsq: { kind: "pres", items: [["dv-neuro", "cNeuro"], ["dv-life", "cLife"], ["dv-renal", "cRenal", "", "dv-renalHint"], ["dv-liver", "cLiver"], ["dv-margin", "cMargin"]] },
  dvRelq: { kind: "pres", items: [["dv-rt", "cRt"], ["dv-stric", "cStric"], ["dv-sphinc", "cSphinc"], ["dv-dext", "cDext"]] },
  nbq: { kind: "yes", items: [["nb-ureth", "nbUreth"], ["nb-sphinc", "nbSphinc"], ["nb-bowel", "nbBowel"], ["nb-comp", "nbComp"]] },
  ctxq: { kind: "pres", items: [["cx-abd", "cxAbd"], ["cx-rt", "cxRt"], ["cx-support", "cxSupport", "", "", "yes"]] },
  toxq: { kind: "pres", items: [["tx-neuro", "txNeuro"], ["tx-skin", "txSkin"], ["tx-renal", "txRenal"], ["tx-immune", "txImmune"], ["tx-glyc", "txGlyc"], ["tx-heme", "txHeme"]] },
};
function buildTri() {
  for (const [box, def] of Object.entries(TRI)) {
    const el = $(box); el.innerHTML = "";
    for (const [id, key, pts = "", hintId = "", kind = def.kind] of def.items) {
      const row = document.createElement("div"); row.className = "tri";
      const lab = document.createElement("label"); lab.htmlFor = id;
      const s1 = document.createElement("span"); s1.textContent = t(key); lab.append(s1);
      if (pts) { const p = document.createElement("span"); p.className = "pts"; p.textContent = " " + pts; lab.append(p); }
      const hint = document.createElement("span"); hint.className = "auto"; hint.id = hintId || id + "-hint"; lab.append(" ", hint);
      const s = document.createElement("select"); s.id = id;
      s.add(new Option(t("notAssessed"), ""));
      s.add(new Option(t(kind === "yes" ? "no" : "absent"), "0"));
      s.add(new Option(t(kind === "yes" ? "yes" : "present"), "1"));
      row.append(lab, s); el.append(row);
    }
  }
  const cfs = $("cfs"); while (cfs.options.length > 1) cfs.remove(1);
  for (let i = 1; i <= 9; i++) cfs.add(new Option(`${i} – ${t("cfs" + i)}`, i));
}
const triLabel = (id) => { const e = $(id); return e.parentElement.querySelector("label span").textContent; };

// ---------- Paciente de exemplo (fictício, completo) ----------
const EXAMPLE = {
  age: 77, sex: "M", wt: 72, ht: 1.70, cr: 1.1, alb: 3.6, hb: 12.1, ecog: "1", asa: "3", ct: "cT3", cn: "0",
  hist: "pure", cis: "0", ureth: "0", hydro: "0", lvi: "na", smoke: "former", pref: "none",
  "g8-A": "1", "g8-B": "2", "g8-C": "2", "g8-E": "2", "g8-H": "0", "g8-P": "0", "mna-d": "0",
  cfs: "4", grip: 29, ctdate: "2026-10-12", pr: 8.1, pl: 8.6, neo: "gc", neolast: "2026-11-02", toxrec: "yes",
  "rk-serious": 22.4, "rk-any": 38.0, "rk-death": 2.1, "rk-los": 8.5, "rk-epi": "Lee (4y)", "rk-epr": 27,
  tri: { "cci-mi": "1", "cci-copd": "1", "cci-dm": "1", "nb-ureth": "1", "nb-sphinc": "1", "nb-bowel": "1", "nb-comp": "1", "cx-support": "1" },
  fillAbsent: ["cisq", "cciq", "dvAbsq", "dvRelq", "ctxq", "toxq"],
};
let manualAge = "";
let manualUrethraRequirement = "";
let exampleLoaded = false;

function loadPatient(p) {
  document.querySelectorAll("#p-pt input, #p-fr input, #p-cis input, #p-risk input").forEach((e) => { if (e.id !== "cm" && e.id !== "cf") e.value = ""; });
  document.querySelectorAll("#p-pt select, #p-fr select:not(#ref), #p-cis select, #p-dv select").forEach((e) => { e.value = ""; });
  $("hideId").checked = false;
  exampleLoaded = p === EXAMPLE;
  $("exampleNote").hidden = !exampleLoaded;
  manualAge = "";
  manualUrethraRequirement = "";
  $("evaldate").value = "";
  for (const [k, v] of Object.entries(p)) if (!["tri", "fillAbsent"].includes(k) && $(k)) $(k).value = v;
  for (const [k, v] of Object.entries(p.tri || {})) if ($(k)) $(k).value = v;
  (p.fillAbsent || []).forEach(fillAbsent);
  update();
}
function fillAbsent(box) { document.querySelectorAll(`#${box} select`).forEach((s) => { if (s.value === "" && !s.disabled) s.value = "0"; }); }

// ---------- Tradução ----------
function applyLang(l) {
  lang = LANGS[l] ? l : "pt"; t = makeT(lang);
  document.documentElement.lang = lang === "pt" ? "pt-BR" : lang;
  $("lang").value = lang;
  const keep = {}; document.querySelectorAll("#g8q select, .trilist select, #cfs").forEach((e) => { keep[e.id] = e.value; });
  if ($("nb-ureth")?.disabled) keep["nb-ureth"] = manualUrethraRequirement;
  document.querySelectorAll("[data-i18n]").forEach((e) => { e.textContent = t(e.dataset.i18n); });
  buildG8(); buildTri();
  for (const [id, v] of Object.entries(keep)) { const e = $(id); if (e) e.value = v; }
  try { localStorage.setItem("cystorisk.lang", lang); } catch (e) { /* sem armazenamento */ }
  update();
}

// ---------- Cálculo e renderização ----------
function update() {
  $("copyMsg").textContent = "";
  $("verTxt").textContent = `v${S.APP_VERSION} (${S.APP_DATE})`;
  if (!$("evaldate").value) $("evaldate").value = todayIso();
  // Idade automática pela data de nascimento (só na memória da aba; nada é salvo).
  const birth = $("dob");
  const birthDate = birth.value;
  const validBirthDate = birth.validity.valid;
  const dobAge = validBirthDate ? S.ageFromBirthDate(birthDate) : null;
  markInvalid(birth, !validBirthDate || (birthDate !== "" && dobAge == null));
  const ageField = $("age");
  if (!ageField.readOnly) manualAge = ageField.value;
  else if (dobAge == null) ageField.value = manualAge;
  ageField.readOnly = dobAge != null; $("ageAuto").hidden = dobAge == null;
  $("ageAuto").textContent = " · " + t("ageAuto");
  if (dobAge != null) ageField.value = dobAge;
  // Ocultar identificação (LGPD): nome e nascimento saem do resumo rápido e do resumo copiado/impresso.
  const anon = $("hideId").checked;
  document.body.classList.toggle("anon", anon); $("hideIdNote").hidden = !anon;
  const pname = anon ? "" : $("pname").value.trim(), dob = !anon && dobAge != null ? fmtDate(birthDate) : "";
  const idTxt = [pname, dob && `${t("dobShort")} ${dob}`].filter(Boolean).join(", ");

  // Os limites do campo idade se aplicam à idade informada manualmente.
  if (dobAge != null) markInvalid(ageField, false);
  const age = dobAge ?? num("age"), sexV = sel("sex"), female = sexV === "F", wt = num("wt"), ht = num("ht");
  const ecog = selNum("ecog"), asa = selNum("asa"), cnV = sel("cn"), cn = cnV == null ? null : cnV === "1";
  const histV = sel("hist"), ur = sel("ureth"), hy = selNum("hydro"), hb = num("hb");
  const creatinine = numberField("cr"), albumin = numberField("alb");
  const cr = creatinine.value, alb = albumin.value;
  const b = S.bmi(wt, ht);
  const clCG = sexV ? S.cockcroftGault({ age, weightKg: wt, creatinine: cr, female }) : null;
  const { value: clM, invalid: invalidMeasured } = numberField("crm");
  const cl = invalidMeasured ? null : clM ?? clCG;
  $("bmi").textContent = b ? fmt(b, 1) : "–"; $("clcr").textContent = fmtClearance(clCG);
  const asaR = asa ? ["", "I", "II", "III", "IV"][asa] : "–";
  const stage = `${$("ct").value || "cT?"}${cn == null ? "N?" : cn ? "N+" : "N0"}`;
  const sexTxt = sexV ? (female ? "F" : "M") : "–";
  $("qPt").textContent = `${pname ? pname + " · " : ""}${histV && histV !== "pure" ? "⚠ " + t("variantFlag") + " · " : ""}${age ?? "–"} ${t("years")} · ${sexTxt} · ${t("bmi")} ${b ? fmt(b, 1) : "–"} · ${t("crcl").split(" ")[0]} ${fmtClearance(cl)} · ECOG ${ecog ?? "–"} · ASA ${asaR} · ${stage}`;
  const missing = []; // pendências essenciais (rótulos já traduzidos)
  const need = (cond, key) => { if (cond) missing.push(t(key)); };
  need(age == null, "age"); need(!sexV, "sex"); need(wt == null, "weight"); need(ht == null, "height"); need(cr == null, "creatinine");
  need(ecog == null, "ecog"); need(asa == null, "asa"); need(cnV == null, "cN");
  if (invalidMeasured) missing.push(t("crMeasured") + " (" + t("invalidValue").toLowerCase() + ")");

  // Hemoglobina
  const an = sexV ? S.anemia(hb, female) : null;
  $("hbPill").hidden = !an; if (an) setPill($("hbPill"), an.anemic ? "warn" : "ok", an.anemic ? t("anemia") : t("noAnemia"));

  // G8 (F e idade automáticos; vazios se IMC ou idade faltarem)
  $("g8-F").value = b ? S.bmiPoints(b) : "";
  $("g8-Age").value = age != null ? S.g8AgePoints(age) : "";
  const g = (id) => { const v = $("g8-" + id).value; return v === "" ? null : parseFloat(v); };
  const g8 = S.g8({ A: g("A"), B: g("B"), C: g("C"), E: g("E"), F: g("F"), H: g("H"), P: g("P"), ageItem: g("Age") });
  const g8t = g8.complete ? fmtN(g8.total) : `${fmtN(g8.min)}–${fmtN(g8.max)}`;
  const g8Lbl = g8.vulnerable == null ? t("incomplete") : t(g8.vulnerable ? "vulnerable" : "notVulnerable");
  $("g8tot").textContent = g8t + " / 17"; $("sumG8").textContent = g8t;
  [$("g8pill"), $("sumG8p")].forEach((e) => setPill(e, g8.vulnerable == null ? "na" : g8.vulnerable ? "bad" : "ok", g8Lbl));
  if (!g8.complete && g8.vulnerable == null) missing.push(`G8 (${g8.missing.map((k) => (k === "ageItem" ? t("g8Age") : k)).join(", ")})`);

  const mna = S.mnaSF({ A: g("A"), B: g("B"), C: g("C"), D: selNum("mna-d"), E: g("E"), F: g("F") });
  const mnaL = mna.status ? t({ normal: "mnaNormal", risk: "mnaRisk", malnourished: "mnaMal" }[mna.status]) : t("incomplete");
  const mnaT = mna.complete ? String(mna.total) : `${mna.min}–${mna.max}`;
  $("mnaTot").textContent = mnaT + " / 14"; setPill($("mnaPill"), { normal: "ok", risk: "warn", malnourished: "bad" }[mna.status] || "na", mnaL);
  if (!mna.status) missing.push(`MNA-SF (${mna.missing.join(", ")})`);

  // CFS e preensão palmar (recomendados, não bloqueiam)
  const cfs = selNum("cfs"), cfsB = S.cfsBand(cfs);
  $("cfsTot").textContent = cfs ? cfs + " / 9" : "–";
  setPill($("cfsPill"), !cfsB ? "na" : cfsB === "fit" ? "ok" : cfsB === "vulnerable" ? "warn" : "bad", cfsB ? t("cfsB_" + cfsB) : t("notAssessed"));
  const grip = num("grip"), lg = sexV ? S.lowGrip(grip, female) : null;
  $("gripPill").hidden = lg == null; if (lg != null) setPill($("gripPill"), lg ? "warn" : "ok", t(lg ? "gripLow" : "gripOk"));

  // Psoas: exige os dois lados
  const custom = $("ref").value === "custom"; $("customRow").hidden = !custom;
  const pr = num("pr"), pl = num("pl");
  const cutoffs = custom ? { male: num("cm"), female: num("cf") } : S.PSOAS_CUTOFFS_HAMAGUCHI;
  const ps = sexV ? S.psoasIndex({ rightCm2: pr, leftCm2: pl, heightM: ht, female, cutoffs }) : null;
  const [pmiDisplay, cutoffDisplay] = ps ? roundWithCutoff(ps.pmi, ps.cutoff, 2).map(localDecimal) : [];
  const oneSide = (pr > 0) !== (pl > 0);
  const pmiL = ps ? t(ps.low ? "pmiLow" : "pmiOk", { x: cutoffDisplay }) : oneSide ? t("psoasBoth") : t("notMeasured");
  $("pmi").textContent = pmiDisplay ?? "–"; $("sumPMI").textContent = $("pmi").textContent;
  [$("pmipill"), $("sumPMIp")].forEach((e) => setPill(e, !ps ? (oneSide ? "warn" : "na") : ps.low ? "bad" : "ok", pmiL));
  const ctd = dateValue("ctdate"), ctAgo = S.daysSince(ctd);

  // Tumor e uretra
  const uSt = S.urethraStatus(ur);
  const nbU = $("nb-ureth");
  if (uSt === "blocked") {
    if (!nbU.disabled) manualUrethraRequirement = nbU.value;
    nbU.value = "0";
  } else if (nbU.disabled) {
    nbU.value = manualUrethraRequirement;
  }
  nbU.disabled = uSt === "blocked";
  $("nbUrethNote").textContent = uSt === "blocked" ? t("nbBlocked") : uSt === "frozen" ? t("nbFrozen", { x: optText("ureth").toLowerCase() }) : "";
  const notes = [];
  if (uSt === "blocked") notes.push(t("noteUrethraBlock"));
  if (uSt === "frozen") notes.push(t("noteUrethraFrozen"));
  if (hy) notes.push(t("noteHydro"));
  if (histV && histV !== "pure") notes.push(t("noteVariant"));
  $("tumorNote").textContent = notes.join(" ");

  // Cisplatina (Galsky + zona cinzenta renal)
  const ce = S.cisplatinEligibility({ ecog, crcl: cl, hearingLoss: triVal("cis-hear"), neuropathy: triVal("cis-neur"), heartFailure: triVal("cis-hf") });
  const cKeys = { ecog: "critEcog", crcl: "critCrcl", hearing: "critHearing", neuropathy: "critNeuro", heartFailure: "critHf" };
  $("cisItems").innerHTML = "";
  for (const [k, v] of Object.entries(ce.criteria)) {
    const s = document.createElement("span");
    const renalGrey = k === "crcl" && ce.renal === "grey";
    setPill(s, v == null ? "na" : renalGrey ? "warn" : v ? "bad" : "ok", `${t(cKeys[k])}: ${v == null ? t("notAssessed") : t(v ? "yes" : "no")}`);
    $("cisItems").append(s);
  }
  const cisWhy = Object.entries(ce.criteria).filter(([, v]) => v).map(([k]) => t(cKeys[k])).join(", ");
  const cisMiss = ce.missing.map((k) => t(cKeys[k]).replace(/ [<≥].*$/, "")).join(", ");
  const cisCls = { eligible: "ok", borderline: "warn", ineligible: "bad", incomplete: "na" }[ce.status];
  const cisLbl = t("cis_" + ce.status);
  setPill($("cisPill"), cisCls, cisLbl + (ce.status === "ineligible" ? " (Galsky)" : ""));
  setPill($("sumCisp"), cisCls, cisLbl);
  $("sumCis").textContent = { eligible: t("yes"), borderline: t("renalGreyRange"), ineligible: t("no"), incomplete: "–" }[ce.status];
  $("cisRenal").textContent = (clM != null ? t("crUsingMeasured") + " " : "") + (ce.renal ? t("renal_" + ce.renal) : "");
  $("cisHist").textContent = histV === "ne" ? t("cisNe") : histV && histV !== "pure" ? t("cisVariant") : "";
  if (ce.status === "incomplete") missing.push(`${t("tabCis")} (${cisMiss})`);

  // Tratamento sistêmico pré-operatório
  const neo = sel("neo"), treated = neo && neo !== "upfront";
  document.querySelectorAll(".neoOnly").forEach((e) => { e.hidden = !treated; });
  const neoLast = dateValue("neolast");
  const neoAgo = treated ? S.daysSince(neoLast) : null;
  $("neoDays").textContent = neoAgo != null && neoAgo >= 0 ? `(${t("daysAgo", { n: neoAgo })})` : "";
  const tox = treated ? TRI.toxq.items.filter(([id]) => triVal(id) === true).map(([id]) => triLabel(id)) : [];
  const toxNotRec = treated && $("toxrec").value === "no";
  const nn = [];
  if (treated && triVal("tx-immune")) nn.push(t("noteImmune"));
  if (treated && triVal("tx-glyc")) nn.push(t("noteGlyc"));
  if (toxNotRec) nn.push(t("noteToxNotRec"));
  $("neoNoteDyn").textContent = nn.join(" ");

  // AA-CCI (hierárquico, três estados) e CABEM
  const cciSt = Object.fromEntries(S.CHARLSON_ITEMS.map(([k]) => [k, triVal("cci-" + k)]));
  for (const [mild, severe] of S.CHARLSON_HIERARCHY) {
    const h = $("cci-" + mild + "-hint");
    h.textContent = cciSt[severe] === true ? `(${t("cciSuperseded", { x: triLabel("cci-" + severe) })})` : "";
  }
  const cci = S.ageAdjustedCharlson(age, cciSt);
  $("cciTot").textContent = cci.complete ? cci.total : `${cci.min}–${cci.max}`;
  $("cciAge").textContent = cci.agePts != null ? t("cciAge", { x: cci.agePts }) : "";
  const cb = S.cabem({ ecog, asa, aaCci: cci.total, aaCciMin: cci.min, aaCciMax: cci.max, age, mnaSf: mna.total, mnaMin: mna.min, mnaMax: mna.max, nodePositive: cn });
  const cbKeys = { ecog: "cbEcog", asa: "cbAsa", aaCci: "cbCci", age: "cbAge", mna: "cbMna", nodes: "cbNodes" };
  $("cbItems").innerHTML = "";
  for (const [k, v] of Object.entries(cb.criteria)) { const s = document.createElement("span"); setPill(s, v == null ? "na" : v ? "bad" : "ok", `${t(cbKeys[k])}: ${v == null ? "?" : v ? 1 : 0}`); $("cbItems").append(s); }
  $("cbAgeNote").hidden = age !== 75; $("cbAgeNote").textContent = t("cbAge75");
  const bandCls = { intestinal: "ok", overlapLow: "warn", ureterostomy: "warn", overlapHigh: "bad", highRisk: "bad" };
  const bandRange = { intestinal: "0–1", overlapLow: t("overlap2"), ureterostomy: "3", overlapHigh: t("overlap4"), highRisk: "5–6" };
  const bandTxt = cb.band ? t("band_" + cb.band) : t("cbIncomplete", { a: cb.min, b: cb.max });
  $("cbTot").textContent = cb.complete ? cb.score + " / 6" : `${cb.min}–${cb.max} / 6`; $("cbRec").textContent = bandTxt;
  setPill($("cbPill"), cb.band ? bandCls[cb.band] : "na", cb.band ? bandRange[cb.band] : t("incomplete"));
  $("sumCB").textContent = cb.complete ? cb.score : `${cb.min}–${cb.max}`;
  setPill($("sumCBp"), cb.band ? bandCls[cb.band] : "na", cb.band ? t("qcb_" + cb.band) : t("incomplete"));
  if (!cci.complete && !(cb.criteria.aaCci != null)) missing.push(t("cciMissing", { n: cci.missing.filter((k) => k !== "age").length }));

  // Derivação: contraindicações e requisitos (três estados)
  $("dv-renalHint").textContent = cl == null ? "" : `(${t("crcl").split(" ")[0]} ${fmtClearance(cl)} mL/min)`;
  const absIds = TRI.dvAbsq.items.map(([id]) => id), relIds = TRI.dvRelq.items.map(([id]) => id);
  const absV = absIds.map(triVal), relV = relIds.map(triVal);
  const absoluteContra = absV.some((v) => v === true) ? true : absV.some((v) => v === null) ? null : false;
  const absOn = absIds.filter((id) => triVal(id) === true), relOn = relIds.filter((id) => triVal(id) === true);
  const absNA = absV.filter((v) => v === null).length;
  setPill($("dvPill"), absOn.length ? "bad" : relOn.length ? "warn" : absNA ? "na" : "ok",
    absOn.length ? t("contraAbs") : relOn.length ? t("contraRel") : absNA ? t("contraNA", { n: absNA }) : t("contraNone"));
  if (absNA) missing.push(t("contraMissing", { n: absNA }));
  const dvn = [];
  if (triVal("cx-rt") === true && triVal("dv-rt") !== true) dvn.push(t("noteRtLink"));
  if (triVal("cx-abd") === true) dvn.push(t("noteAbd"));
  $("dvCtxNote").textContent = dvn.join(" ");
  const reqIds = TRI.nbq.items.map(([id]) => id), reqV = reqIds.map(triVal);
  const reqN = reqV.filter((v) => v === true).length;
  const reqMet = reqV.some((v) => v === false) ? false : reqV.every((v) => v === true) ? true : null;
  setPill($("nbPill"), reqMet ? "ok" : reqMet === false ? "bad" : "na", reqMet ? t("reqsOk") : reqMet === false ? t("reqsFail") : t("reqsN", { n: reqN, t: reqIds.length }));

  const sg = S.diversionSuggestion({ cabemScore: cb.score, absoluteContra, relativeContra: relOn.length > 0, neobladderReqsMet: reqMet, urethraBlocked: uSt === "blocked" });
  const sgCls = { incomplete: "na", highRisk: "bad", overlapHigh: "bad", ureterostomy: "warn", conduit: "ok", neobladder: "ok" }[sg.key];
  const sgLabel = t(sg.reason === "pending" ? "s_pending" : "s_" + sg.key) + (sg.overlap ? " · " + t("orUreterostomy") : "");
  const sgText = sg.key === "incomplete" ? t("tIncomplete", { x: cb.missing.map((k) => t(cbKeys[k]).replace(/ [<≥>].*$/, "")).join(", "), a: cb.min, b: cb.max })
    : t(sg.key === "conduit" ? "tConduit_" + sg.reason : "t_" + sg.key, { s: cb.score }) + (sg.relative ? t("tRelative") : "") + (sg.overlap ? t("tOverlap2") : "");
  setPill($("recPill"), sgCls, sgLabel); setPill($("qRec"), sgCls, sgLabel);
  $("recTxt").textContent = sgText;

  // NSQIP
  const riskSerious = dec(numberField("rk-serious"), "%");
  const riskAny = numberField("rk-any"), riskDeath = numberField("rk-death");
  const riskStay = numberField("rk-los"), progMortality = numberField("rk-epr");
  $("sumNS").textContent = riskSerious;

  // Contexto
  const smoke = sel("smoke"), pref = sel("pref"), support = triVal("cx-support");

  // Plano de otimização (pré-habilitação)
  const stoma = ["ureterostomy", "conduit", "overlapHigh"].includes(sg.key) || sg.overlap || pref === "incont";
  const plan = S.prehabPlan({
    g8Vulnerable: g8.vulnerable, mnaStatus: mna.status, albuminLow: alb != null ? alb < 3.5 : null,
    frail: cfs != null ? cfs >= 5 : null, lowMuscle: ps ? ps.low : null, lowGrip: lg,
    anemia: an ? an.anemic : null, smoker: smoke === "current",
    cardiac: cciSt.mi === true || cciSt.chf === true || triVal("cis-hf") === true,
    immuneTox: treated && triVal("tx-immune") === true,
    neuropathy: (treated && triVal("tx-neuro") === true) || triVal("cis-neur") === true,
    stoma, supportLacking: support === false, preferenceUnknown: !pref,
  });
  if (toxNotRec) plan.push("toxicity");
  const mdt = ["overlapHigh", "highRisk"].includes(sg.key) || sg.overlap || (histV && histV !== "pure") || ce.status === "borderline";
  if (mdt) plan.push("mdt");
  const planTxt = plan.map((k) => t("pl_" + k));

  // Estado da avaliação
  const complete = missing.length === 0;
  setPill($("qStatus"), complete ? "ok" : "warn", complete ? t("statusComplete") : t("statusIncomplete", { n: missing.length }));
  $("qMissing").textContent = complete ? "" : t("missingL") + ": " + missing.join("; ");

  // Conclusão pré-operatória
  const fnd = [];
  if (g8.vulnerable) fnd.push(t("fG8"));
  if (mna.status === "risk") fnd.push(t("fMnaRisk")); else if (mna.status === "malnourished") fnd.push(t("fMnaMal"));
  if (ps && ps.low) fnd.push(t("fPmi"));
  if (cfs >= 5) fnd.push(t("fCfs", { x: cfs }));
  if (lg) fnd.push(t("fGrip"));
  if (an && an.anemic) fnd.push(t("fAnemia", { x: fmt(hb, 1) }));
  if (smoke === "current") fnd.push(t("fSmoke"));
  const conc = [];
  conc.push(fnd.length ? t("cWith", { x: joinList(fnd) }) : g8.vulnerable === false && mna.status === "normal" ? t("cNone") : "");
  conc.push(t("cCis_" + ce.status, { x: fmtClearance(cl), w: cisWhy }));
  if (treated) conc.push(t("cNeo", { x: optText("neo") }) + (toxNotRec ? " " + t("cToxNotRec") : ""));
  conc.push(sg.key === "incomplete" ? t("cDiv_incomplete") : t("cDiv_" + (sg.key === "conduit" && sg.reason === "pending" ? "pending" : sg.key), { s: cb.score }) + (sg.overlap ? " " + t("cOverlap2") : ""));
  if (plan.some((k) => ["geriatric", "nutrition", "multimodal", "physio"].includes(k))) conc.push(t("cPrehab"));
  if (!complete) conc.push(t("cProvisional"));
  const conclusion = conc.filter(Boolean).join(" ");

  // Resumo
  const yn = (v) => (v == null ? t("notAssessed").toLowerCase() : t(v ? "yes" : "no").toLowerCase());
  const ctx = [
    `${t("hbShort")} ${hb != null ? fmt(hb, 1) + " g/dL" + (an && an.anemic ? " (" + noParen(t("anemia")).toLowerCase() + ")" : "") : "–"}`,
    `${t("smoke").toLowerCase()}: ${optText("smoke").toLowerCase()}`,
    `${t("cxAbd").toLowerCase()}: ${yn(triVal("cx-abd"))}`,
    `${t("cxRt").toLowerCase()}: ${yn(triVal("cx-rt"))}`,
    `${t("cxSupportShort")}: ${yn(support)}`,
    `${t("pref").toLowerCase()}: ${optText("pref").toLowerCase()}`,
  ].join(" · ");
  const neoLine = !neo ? t("notAssessed").toLowerCase() : !treated ? optText("neo") :
    `${optText("neo")}${neoLast ? ", " + t("neoLastShort") + " " + fmtDate(neoLast) + (neoAgo != null && neoAgo >= 0 ? " (" + t("daysAgo", { n: neoAgo }) + ")" : "") : ""} · ${t("toxShort")}: ${tox.length ? tox.join(", ").toLowerCase() : TRI.toxq.items.some(([id]) => triVal(id) == null) ? t("notAssessed").toLowerCase() : t("noneF")}${$("toxrec").value ? " (" + optText("toxrec").toLowerCase() + ")" : ""}`;
  const labelsOf = (ids) => ids.map(triLabel).join("; ");
  // Cartões do relatório (modelo da revisão): G8, MNA-SF, PMI, CABEM
  const cards = [
    { k: "G8", v: g8.complete ? `${fmtN(g8.total)}/17` : `${fmtN(g8.min)}–${fmtN(g8.max)}/17`, d: g8.vulnerable == null ? t("incomplete") : t(g8.vulnerable ? "cardG8Bad" : "notVulnerable"), c: g8.vulnerable ? "bad" : "" },
    { k: "MNA-SF", v: `${mnaT}/14`, d: mnaL, c: mna.status === "malnourished" ? "bad" : mna.status === "risk" ? "warn" : "" },
    { k: "PMI", v: pmiDisplay ?? "–", d: ps ? t(ps.low ? "cardPmiLow" : "cardPmiOk") : pmiL, c: ps && ps.low ? "bad" : "" },
    { k: "CABEM", v: cb.complete ? `${cb.score}/6` : `${cb.min}–${cb.max}/6`, d: cb.band ? t("cardCb_" + cb.band) : t("incomplete"), c: cb.band && cb.band !== "intestinal" ? (["overlapHigh", "highRisk"].includes(cb.band) ? "bad" : "warn") : "" },
  ];
  const headline = t(sexV ? (female ? "headF" : "headM") : "headX", { a: age ?? "–", s: stage }) + (idTxt ? ` · ${idTxt}` : "");
  const header = {
    title: `CystoRisk · ${t("tagline")}`,
    metadata: `${t("evalDate")}: ${fmtDate($("evaldate").value) || "–"} · CystoRisk v${S.APP_VERSION} (${fmtDate(S.APP_DATE)})${exampleLoaded ? " · " + t("example") : ""}`,
    warning: complete ? "" : `${t("incompleteHead")}: ${missing.join("; ")}`,
    headline,
    cards,
  };
  const details = [
    t("sumDetails"),
    `${t("sumPatient")}: ${idTxt ? idTxt + " · " : ""}${age ?? "–"} ${t("years")}, ${sexV ? t(female ? "female" : "male").toLowerCase() : "–"}, ${t("bmi")} ${b ? fmt(b, 1) : "–"} kg/m², ${stage}`,
    `${t("sumTumor")}: ${optText("hist")} · CIS ${optText("cis").toLowerCase()} · ${t("urethraShort")} ${optText("ureth").toLowerCase()} · ${t("hydro").toLowerCase()} ${optText("hydro").toLowerCase()} · LVI ${optText("lvi").toLowerCase()}`,
    `ECOG ${ecog ?? "–"} · ASA ${asaR} · ${t("creatinine").replace(" (mg/dL)", "")} ${dec(creatinine)} mg/dL (${t("crcl").split(" ")[0]} ${fmtClearance(clCG)} mL/min${clM != null ? "; " + t("measuredShort") + " " + fmtClearance(clM) : ""}) · ${t("albumin").replace(" (g/dL)", "")} ${dec(albumin)} g/dL`,
    `${t("sumContext")}: ${ctx}`,
    `${t("sumNeo")}: ${neoLine}`, "",
    t("sumFrailty"),
    `- G8: ${g8t}/17 (${noParen(g8Lbl).toLowerCase()})`,
    `- MNA-SF: ${mnaT}/14 (${mnaL.toLowerCase()})`,
    `- CFS: ${cfs ? cfs + "/9 (" + t("cfsB_" + cfsB).toLowerCase() + ")" : t("notAssessed").toLowerCase()}${grip != null ? " · " + t("gripShort") + " " + fmtN(grip) + " kg" + (lg != null ? " (" + t(lg ? "gripLow" : "gripOk").toLowerCase() + ")" : "") : ""}`,
    `- Psoas (PMI L3): ${ps ? pmiDisplay + " cm²/m² – " + pmiL.toLowerCase() : pmiL.toLowerCase()}${ctd ? " · " + t("ctShort") + " " + fmtDate(ctd) + (ctAgo != null && ctAgo >= 0 ? " (" + t("daysAgo", { n: ctAgo }) + ")" : "") : ""}`, "",
    `${t("sumCis")}: ${lc1(cisLbl)}${ce.status === "ineligible" ? " (" + cisWhy + ")" : ce.status === "incomplete" ? " (" + t("missingL").toLowerCase() + ": " + cisMiss + ")" : ""}${ce.renal && ce.status !== "borderline" ? " · " + t("renalShort_" + ce.renal) : ""}${clM != null ? " · " + t("crUsingMeasured") : ""}`, "",
    t("sumDiv"),
    `- CABEM ${cb.complete ? cb.score : cb.min + "–" + cb.max}/6${cb.min ? " (" + Object.entries(cb.criteria).filter(([, v]) => v).map(([k]) => t(cbKeys[k])).join(", ") + ")" : ""} · AA-CCI ${cci.complete ? cci.total : cci.min + "–" + cci.max}`,
    `- ${t("contraTitle")}: ${absOn.length ? labelsOf(absOn) : absNA ? t("contraNA", { n: absNA }).toLowerCase() : t("none")}${relOn.length ? " · " + t("relativeL") + ": " + labelsOf(relOn) : ""}`,
    `- ${t("nbTitle")}: ${reqMet ? t("reqsOk").toLowerCase() : reqMet === false ? t("reqsFail").toLowerCase() : t("reqsN", { n: reqN, t: reqIds.length })}`,
    `- ${t("divSuggested")}: ${sgLabel}`, "",
    `${t("sumRisk")} (ACS-NSQIP): ${t("rkSerious").replace(" (%)", "").toLowerCase()} ${riskSerious}, ${t("rkAny").replace(" (%)", "").toLowerCase()} ${dec(riskAny, "%")}, ${t("rkDeath").replace(" (%)", "").toLowerCase()} ${dec(riskDeath, "%")}, ${t("stay")} ${dec(riskStay)} ${t("days")}`,
    `${t("sumProg")} (ePrognosis – ${$("rk-epi").value || "–"}): ${t("mortality")} ${dec(progMortality, "%")}`, "",
    `${t("sources")}: Bellera 2012 (G8); Kaiser 2009 (MNA-SF); Rockwood 2005 (CFS); Cruz-Jentoft 2019 (EWGSOP2); Hamaguchi 2016 (psoas); Galsky 2011; Korkes 2021 (CABEM); Charlson 1987/1994; WHO (Hb); EAU MIBC 2026; ICUD-EAU 2012; AUA/ASCO/SUO 2024; NCCN.`,
    t("reportFoot"),
  ];
  const reportPlan = { items: planTxt, note: t("planNote") };
  $("sumTxt").textContent = [
    header.title, header.metadata, ...[header.warning].filter(Boolean), "",
    header.headline, cards.map((card) => `${card.k} ${card.v} (${card.d.toLowerCase()})`).join(" · "), "",
    t("sumConclusion"), conclusion, "",
    t("sumPlan"), ...(reportPlan.items.length ? reportPlan.items.map((item) => "☐ " + item) : [t("planNone")]),
    reportPlan.note, "", ...details,
  ].join("\n");
  renderSummaryDoc(header, conclusion, reportPlan, details);
}

function renderSummaryDoc(header, conclusion, plan, details) {
  const doc = $("sumDoc"); doc.innerHTML = "";
  let list = null;
  const add = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; doc.append(e); return e; };
  // Negrito no rótulo antes de ": " (itens de lista sempre; parágrafos quando começam com palavra em maiúsculas).
  const labelled = (parent, line, always) => {
    const k = line.indexOf(": ");
    const head = k > 0 ? line.slice(0, k) : "";
    if (k > 0 && k <= 60 && (always || /^[A-ZÀ-ÚÇ]{3,}/.test(head))) { const b = document.createElement("b"); b.textContent = head + ": "; parent.append(b, line.slice(k + 2)); }
    else parent.append(line);
  };
  add("p", "sdtitle").textContent = header.title;
  add("p", "sdmeta").textContent = header.metadata;
  if (header.warning) labelled(add("p", "sdwarn"), header.warning);
  add("p", "sdpt").textContent = header.headline;
  const grid = add("div", "sdcards");
  for (const card of header.cards) {
    const element = document.createElement("div"); element.className = "sdcard";
    const label = document.createElement("span"); label.className = "k"; label.textContent = card.k;
    const value = document.createElement("span"); value.className = "v " + card.c; value.textContent = card.v;
    const description = document.createElement("span"); description.className = "d"; description.textContent = card.d;
    element.append(label, value, description); grid.append(element);
  }
  add("p", "sdhead").textContent = t("sumConclusion");
  labelled(add("p", "sdconc"), conclusion);
  add("p", "sdhead").textContent = t("sumPlan");
  if (plan.items.length) {
    const checklist = add("ul", "sdplan");
    for (const item of plan.items) {
      const row = document.createElement("li");
      const box = document.createElement("span"); box.className = "box"; box.setAttribute("aria-hidden", "true");
      row.append(box, item); checklist.append(row);
    }
  } else {
    add("p").textContent = t("planNone");
  }
  add("p").textContent = plan.note;

  details.forEach((line, i) => {
    if (!line) { list = null; return; }
    if (line.startsWith("- ")) { if (!list) list = add("ul"); const li = document.createElement("li"); labelled(li, line.slice(2), true); list.append(li); return; }
    list = null;
    if (line === line.toUpperCase() && !line.includes(":")) { add("p", "sdhead").textContent = line; return; }
    labelled(add("p", i >= details.length - 2 ? "sdfoot" : ""), line);
  });
}

// ---------- Eventos ----------
document.addEventListener("input", (e) => { if (e.target.id !== "lang") update(); });
document.addEventListener("click", (e) => {
  const f = e.target.closest("[data-fill]"); if (!f) return;
  f.dataset.fill.split(" ").forEach(fillAbsent); update();
});
const tabs = [...document.querySelectorAll('[role="tab"]')];
function activateTab(tab) {
  for (const candidate of tabs) {
    const active = candidate === tab;
    candidate.setAttribute("aria-selected", active);
    candidate.tabIndex = active ? 0 : -1;
    $(candidate.getAttribute("aria-controls")).hidden = !active;
  }
}
tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => activateTab(tab));
  tab.addEventListener("keydown", (event) => {
    const destinations = {
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    const next = tabs[destinations[event.key]];
    activateTab(next);
    next.focus();
  });
});
$("copyBtn").addEventListener("click", () => {
  const text = $("sumTxt").textContent;
  const stillCurrent = () => $("sumTxt").textContent === text;
  const selectReport = () => {
    if (!stillCurrent()) return;
    const range = document.createRange();
    range.selectNodeContents($("sumDoc"));
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    $("copyMsg").textContent = t("selected");
  };
  try {
    navigator.clipboard.writeText(text).then(() => {
      if (stillCurrent()) $("copyMsg").textContent = t("copied");
    }, selectReport);
  } catch {
    selectReport();
  }
});
$("printBtn").addEventListener("click", () => { update(); window.print(); });
$("resetBtn").addEventListener("click", () => loadPatient({}));
const langSel = $("lang");
for (const [k, v] of Object.entries(LANGS)) langSel.add(new Option(v, k));
langSel.addEventListener("change", () => applyLang(langSel.value));

// ---------- Início ----------
let saved = null; try { saved = localStorage.getItem("cystorisk.lang"); } catch (e) { /* sem armazenamento */ }
const nav = (navigator.language || "pt").slice(0, 2);
const startLang = saved || (LANGS[nav] ? nav : "en");
applyLang(startLang);
loadPatient(EXAMPLE);

if ("serviceWorker" in navigator && window.isSecureContext && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register("sw.js").catch((error) => console.warn("CystoRisk service worker:", error));
}
