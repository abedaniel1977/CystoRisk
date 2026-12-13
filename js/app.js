// CystoRisk – interface. Toda a lógica clínica está em scores.js.
// Regra de segurança: nada que não foi preenchido é tratado como normal. Campos vazios = "não avaliado".
import * as S from "./scores.js";
import { LANGS, makeT } from "./i18n.js";

const $ = (id) => document.getElementById(id);
let lang = "pt";
// Módulo de risco oncológico (beta): desligado por padrão; liga com ?onco=1 (só nesta aba, nada é salvo).
const ONCO = S.ONCO_MODULE_DEFAULT || new URLSearchParams(location.search).get("onco") === "1";
let t = makeT(lang);
const num = (id) => { const v = parseFloat($(id).value); return Number.isFinite(v) ? v : null; };
const sel = (id) => { const v = $(id).value; return v === "" ? null : v; };
const selNum = (id) => { const v = sel(id); return v == null ? null : +v; };
const triVal = (id) => { const e = $(id); if (!e || e.value === "") return null; return e.value === "1"; };
const fmt = (n, d) => { const s = n.toFixed(d); return lang === "en" ? s : s.replace(".", ","); };
const fmtN = (n) => (Number.isInteger(n) ? String(n) : fmt(n, 1));
const dec = (id) => { const v = $(id).value; return v === "" ? "–" : (lang === "en" ? v : v.replace(".", ",")); };
function setPill(el, cls, txt) { el.className = "pill " + cls; el.textContent = txt; }
const optText = (id) => { const s = $(id); return s.value === "" ? t("notAssessed") : s.options[s.selectedIndex].text; };
const joinList = (xs) => (xs.length <= 1 ? xs.join("") : xs.slice(0, -1).join(", ") + " " + t("and") + " " + xs[xs.length - 1]);
const noParen = (s) => s.replace(/ \([^)]*\)$/, "");
const lc1 = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const fmtDate = (iso) => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return lang === "en" ? iso : `${d}/${m}/${y}`; };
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
      const s1 = document.createElement("span"); s1.textContent = t(key); s1.dataset.i18nKey = key; lab.append(s1);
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
function loadPatient(p) {
  document.querySelectorAll("#p-pt input, #p-fr input, #p-cis input, #p-risk input, #p-onc input").forEach((e) => { if (e.id !== "cm" && e.id !== "cf") e.value = ""; });
  document.querySelectorAll("#p-pt select, #p-fr select:not(#ref), #p-cis select, #p-dv select, #p-onc select").forEach((e) => { e.value = ""; });
  $("hideId").checked = false;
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
  const keep = {}; document.querySelectorAll("#g8q select, .trilist select, #cfs").forEach((e) => { keep[e.id] = e.value; });
  document.querySelectorAll("[data-i18n]").forEach((e) => { e.textContent = t(e.dataset.i18n); });
  buildG8(); buildTri();
  for (const [id, v] of Object.entries(keep)) { const e = $(id); if (e) e.value = v; }
  try { localStorage.setItem("cystorisk.lang", lang); } catch (e) { /* sem armazenamento */ }
  update();
}

// ---------- Cálculo e renderização ----------
function update() {
  $("verTxt").textContent = `v${S.APP_VERSION} (${S.APP_DATE})`;
  if (!$("evaldate").value) $("evaldate").value = todayIso();
  // Idade automática pela data de nascimento (só na memória da aba; nada é salvo).
  const dobAge = S.ageFromBirthDate($("dob").value);
  $("age").readOnly = dobAge != null; $("ageAuto").hidden = dobAge == null;
  $("ageAuto").textContent = " · " + t("ageAuto");
  if (dobAge != null) $("age").value = dobAge;
  // Ocultar identificação (LGPD): nome e nascimento saem do resumo rápido e do resumo copiado/impresso.
  const anon = $("hideId").checked;
  document.body.classList.toggle("anon", anon); $("hideIdNote").hidden = !anon;
  const pname = anon ? "" : $("pname").value.trim(), dob = !anon && dobAge != null ? fmtDate($("dob").value) : "";
  const idTxt = [pname, dob && `${t("dobShort")} ${dob}`].filter(Boolean).join(", ");

  const age = num("age"), sexV = sel("sex"), female = sexV === "F", wt = num("wt"), ht = num("ht"), cr = num("cr");
  const ecog = selNum("ecog"), asa = selNum("asa"), cnV = sel("cn"), cn = cnV == null ? null : cnV === "1";
  const histV = sel("hist"), ur = sel("ureth"), hy = selNum("hydro"), alb = num("alb"), hb = num("hb");
  const b = S.bmi(wt, ht);
  const clCG = sexV ? S.cockcroftGault({ age, weightKg: wt, creatinine: cr, female }) : null;
  const clM = num("crm"), cl = clM ?? clCG;
  $("bmi").textContent = b ? fmt(b, 1) : "–"; $("clcr").textContent = clCG ? fmt(clCG, 0) : "–";
  const asaR = asa ? ["", "I", "II", "III", "IV"][asa] : "–";
  const stage = `${$("ct").value || "cT?"}${cn == null ? "N?" : cn ? "N+" : "N0"}`;
  const sexTxt = sexV ? (female ? "F" : "M") : "–";
  $("qPt").textContent = `${pname ? pname + " · " : ""}${histV && histV !== "pure" ? "⚠ " + t("variantFlag") + " · " : ""}${age ?? "–"} ${t("years")} · ${sexTxt} · ${t("bmi")} ${b ? fmt(b, 1) : "–"} · ${t("crcl").split(" ")[0]} ${cl ? fmt(cl, 0) : "–"} · ECOG ${ecog ?? "–"} · ASA ${asaR} · ${stage}`;
  const missing = []; // pendências essenciais (rótulos já traduzidos)
  const need = (cond, key) => { if (cond) missing.push(t(key)); };
  need(age == null, "age"); need(!sexV, "sex"); need(wt == null, "weight"); need(ht == null, "height"); need(cr == null, "creatinine");
  need(ecog == null, "ecog"); need(asa == null, "asa"); need(cnV == null, "cN");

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
  const ps = sexV ? S.psoasIndex({ rightCm2: pr, leftCm2: pl, heightM: ht, female, cutoffs: custom ? { male: num("cm"), female: num("cf") } : S.PSOAS_CUTOFFS_HAMAGUCHI }) : null;
  const oneSide = (pr > 0) !== (pl > 0);
  const pmiL = ps ? t(ps.low ? "pmiLow" : "pmiOk", { x: fmt(ps.cutoff, 2) }) : oneSide ? t("psoasBoth") : t("notMeasured");
  $("pmi").textContent = ps ? fmt(ps.pmi, 2) : "–"; $("sumPMI").textContent = ps ? fmt(ps.pmi, 2) : "–";
  [$("pmipill"), $("sumPMIp")].forEach((e) => setPill(e, !ps ? (oneSide ? "warn" : "na") : ps.low ? "bad" : "ok", pmiL));
  const ctd = $("ctdate").value, ctAgo = S.daysSince(ctd);

  // Tumor e uretra
  const uSt = S.urethraStatus(ur);
  const nbU = $("nb-ureth");
  if (uSt === "blocked") { nbU.value = "0"; nbU.disabled = true; } else nbU.disabled = false;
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
  $("sumCis").textContent = { eligible: t("yes"), borderline: "40–59", ineligible: t("no"), incomplete: "–" }[ce.status];
  $("cisRenal").textContent = (clM != null ? t("crUsingMeasured") + " " : "") + (ce.renal ? t("renal_" + ce.renal) : "");
  $("cisHist").textContent = histV === "ne" ? t("cisNe") : histV && histV !== "pure" ? t("cisVariant") : "";
  if (ce.status === "incomplete") missing.push(`${t("tabCis")} (${cisMiss})`);

  // Tratamento sistêmico pré-operatório
  const neo = sel("neo"), treated = neo && neo !== "upfront";
  document.querySelectorAll(".neoOnly").forEach((e) => { e.hidden = !treated; });
  const neoAgo = treated ? S.daysSince($("neolast").value) : null;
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
  $("dv-renalHint").textContent = cl ? `(${t("crcl").split(" ")[0]} ${fmt(cl, 0)} mL/min)` : "";
  const absIds = TRI.dvAbsq.items.map(([id]) => id), relIds = TRI.dvRelq.items.map(([id]) => id);
  const absV = absIds.map(triVal), relV = relIds.map(triVal);
  const absent = absV.some((v) => v === true) ? true : absV.some((v) => v === null) ? null : false;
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

  const sg = S.diversionSuggestion({ cabemScore: cb.score, absoluteContra: absent, relativeContra: relOn.length > 0, neobladderReqsMet: reqMet, urethraBlocked: uSt === "blocked" });
  const sgCls = { incomplete: "na", highRisk: "bad", overlapHigh: "bad", ureterostomy: "warn", conduit: "ok", neobladder: "ok" }[sg.key];
  const sgLabel = t("s_" + sg.key) + (sg.overlap ? " · " + t("orUreterostomy") : "");
  const sgText = sg.key === "incomplete" ? t("tIncomplete", { x: cb.missing.map((k) => t(cbKeys[k]).replace(/ [<≥>].*$/, "")).join(", "), a: cb.min, b: cb.max })
    : t(sg.key === "conduit" ? "tConduit_" + sg.reason : "t_" + sg.key, { s: cb.score }) + (sg.relative ? t("tRelative") : "") + (sg.overlap ? t("tOverlap2") : "");
  setPill($("recPill"), sgCls, sgLabel); setPill($("qRec"), sgCls, sgLabel);
  $("recTxt").textContent = sgText;

  // NSQIP
  $("sumNS").textContent = $("rk-serious").value ? dec("rk-serious") + "%" : "–";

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
  conc.push(t("cCis_" + ce.status, { x: cl ? fmt(cl, 0) : "–", w: cisWhy }));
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
    `${optText("neo")}${$("neolast").value ? ", " + t("neoLastShort") + " " + fmtDate($("neolast").value) + (neoAgo != null && neoAgo >= 0 ? " (" + t("daysAgo", { n: neoAgo }) + ")" : "") : ""} · ${t("toxShort")}: ${tox.length ? tox.join(", ").toLowerCase() : TRI.toxq.items.some(([id]) => triVal(id) == null) ? t("notAssessed").toLowerCase() : t("noneF")}${$("toxrec").value ? " (" + optText("toxrec").toLowerCase() + ")" : ""}`;
  const labelsOf = (ids) => ids.map(triLabel).join("; ");
  // Cartões do relatório (modelo da revisão): G8, MNA-SF, PMI, CABEM
  const cards = [
    { k: "G8", v: g8.complete ? `${fmtN(g8.total)}/17` : `${fmtN(g8.min)}–${fmtN(g8.max)}/17`, d: g8.vulnerable == null ? t("incomplete") : t(g8.vulnerable ? "cardG8Bad" : "notVulnerable"), c: g8.vulnerable ? "bad" : "" },
    { k: "MNA-SF", v: `${mnaT}/14`, d: mnaL, c: mna.status === "malnourished" ? "bad" : mna.status === "risk" ? "warn" : "" },
    { k: "PMI", v: ps ? fmt(ps.pmi, 1) : "–", d: ps ? t(ps.low ? "cardPmiLow" : "cardPmiOk") : pmiL, c: ps && ps.low ? "bad" : "" },
    { k: "CABEM", v: cb.complete ? `${cb.score}/6` : `${cb.min}–${cb.max}/6`, d: cb.band ? t("cardCb_" + cb.band) : t("incomplete"), c: cb.band && cb.band !== "intestinal" ? (["overlapHigh", "highRisk"].includes(cb.band) ? "bad" : "warn") : "" },
  ];
  // Módulo de risco oncológico (beta)
  const oncLines = ONCO ? updateOnco({ age, sexV, female, cn, cci, neo, treated, g8, cfs, cfsB }) : [];
  const headline = t(sexV ? (female ? "headF" : "headM") : "headX", { a: age ?? "–", s: stage }) + (idTxt ? ` · ${idTxt}` : "");
  const L = [
    `CystoRisk · ${t("tagline")}`,
    `${t("evalDate")}: ${fmtDate($("evaldate").value) || "–"} · CystoRisk v${S.APP_VERSION} (${fmtDate(S.APP_DATE)})`,
    ...(complete ? [] : [`${t("incompleteHead")}: ${missing.join("; ")}`]),
    "",
    headline,
    cards.map((c) => `${c.k} ${c.v} (${c.d.toLowerCase()})`).join(" · "),
    "",
    t("sumConclusion"),
    conclusion, "",
    t("sumPlan"),
    ...(planTxt.length ? planTxt.map((x) => "☐ " + x) : [t("planNone")]),
    t("planNote"), "",
    t("sumDetails"),
    `${t("sumPatient")}: ${idTxt ? idTxt + " · " : ""}${age ?? "–"} ${t("years")}, ${sexV ? t(female ? "female" : "male").toLowerCase() : "–"}, ${t("bmi")} ${b ? fmt(b, 1) : "–"} kg/m², ${stage}`,
    `${t("sumTumor")}: ${optText("hist")} · CIS ${optText("cis").toLowerCase()} · ${t("urethraShort")} ${optText("ureth").toLowerCase()} · ${t("hydro").toLowerCase()} ${optText("hydro").toLowerCase()} · LVI ${optText("lvi").toLowerCase()}`,
    `ECOG ${ecog ?? "–"} · ASA ${asaR} · ${t("creatinine").replace(" (mg/dL)", "")} ${dec("cr")} mg/dL (${t("crcl").split(" ")[0]} ${clCG ? fmt(clCG, 0) : "–"} mL/min${clM != null ? "; " + t("measuredShort") + " " + fmt(clM, 0) : ""}) · ${t("albumin").replace(" (g/dL)", "")} ${dec("alb")} g/dL`,
    `${t("sumContext")}: ${ctx}`,
    `${t("sumNeo")}: ${neoLine}`, "",
    t("sumFrailty"),
    `- G8: ${g8t}/17 (${noParen(g8Lbl).toLowerCase()})`,
    `- MNA-SF: ${mnaT}/14 (${mnaL.toLowerCase()})`,
    `- CFS: ${cfs ? cfs + "/9 (" + t("cfsB_" + cfsB).toLowerCase() + ")" : t("notAssessed").toLowerCase()}${grip != null ? " · " + t("gripShort") + " " + fmtN(grip) + " kg" + (lg != null ? " (" + t(lg ? "gripLow" : "gripOk").toLowerCase() + ")" : "") : ""}`,
    `- Psoas (PMI L3): ${ps ? fmt(ps.pmi, 2) + " cm²/m² – " + pmiL.toLowerCase() : pmiL.toLowerCase()}${ctd ? " · " + t("ctShort") + " " + fmtDate(ctd) + (ctAgo != null && ctAgo >= 0 ? " (" + t("daysAgo", { n: ctAgo }) + ")" : "") : ""}`, "",
    `${t("sumCis")}: ${lc1(cisLbl)}${ce.status === "ineligible" ? " (" + cisWhy + ")" : ce.status === "incomplete" ? " (" + t("missingL").toLowerCase() + ": " + cisMiss + ")" : ""}${ce.renal && ce.status !== "borderline" ? " · " + t("renalShort_" + ce.renal) : ""}${clM != null ? " · " + t("crUsingMeasured") : ""}`, "",
    t("sumDiv"),
    `- CABEM ${cb.complete ? cb.score : cb.min + "–" + cb.max}/6${cb.min ? " (" + Object.entries(cb.criteria).filter(([, v]) => v).map(([k]) => t(cbKeys[k])).join(", ") + ")" : ""} · AA-CCI ${cci.complete ? cci.total : cci.min + "–" + cci.max}`,
    `- ${t("contraTitle")}: ${absOn.length ? labelsOf(absOn) : absNA ? t("contraNA", { n: absNA }).toLowerCase() : t("none")}${relOn.length ? " · " + t("relativeL") + ": " + labelsOf(relOn) : ""}`,
    `- ${t("nbTitle")}: ${reqMet ? t("reqsOk").toLowerCase() : reqMet === false ? t("reqsFail").toLowerCase() : t("reqsN", { n: reqN, t: reqIds.length })}`,
    `- ${t("divSuggested")}: ${sgLabel}`, "",
    `${t("sumRisk")} (ACS-NSQIP): ${t("rkSerious").replace(" (%)", "").toLowerCase()} ${dec("rk-serious")}%, ${t("rkAny").replace(" (%)", "").toLowerCase()} ${dec("rk-any")}%, ${t("rkDeath").replace(" (%)", "").toLowerCase()} ${dec("rk-death")}%, ${t("stay")} ${dec("rk-los")} ${t("days")}`,
    `${t("sumProg")} (ePrognosis – ${$("rk-epi").value || "–"}): ${t("mortality")} ${dec("rk-epr")}%`, "",
    ...oncLines,
    `${t("sources")}: Bellera 2012 (G8); Kaiser 2009 (MNA-SF); Rockwood 2005 (CFS); Cruz-Jentoft 2019 (EWGSOP2); Hamaguchi 2016 (psoas); Galsky 2011; Korkes 2021 (CABEM); Charlson 1987/1994; WHO (Hb); EAU MIBC 2026; ICUD-EAU 2012; AUA/ASCO/SUO 2024; NCCN.`,
    t("reportFoot"),
  ];
  $("sumTxt").textContent = L.join("\n");
  renderSummaryDoc(L, complete, cards);
}

// ---------- Módulo de risco oncológico (beta) ----------
// Três dimensões separadas (cirúrgica, oncológica, competitiva), sem escore combinado.
// Bloco pré-op e bloco pós-op opcionais; reaproveita os dados já preenchidos nas outras abas.
function updateOnco(c) {
  const lc = (s) => s.toLowerCase();
  const nd = lc(t("notAssessed"));
  const grade = sel("on-grade"), dx = $("on-dx").value, sx = $("on-sx").value;
  const pT = sel("on-pt"), pN = selNum("on-pn"), lnr = num("on-lnr"), lnp = num("on-lnp"), margin = triVal("on-margin");
  const adj = sel("on-adj"), ct1 = sel("on-ctdna1"), ct2 = sel("on-ctdna2");
  const wCss = S.pct(num("on-w-css")), wOs = S.pct(num("on-w-os")), bRfs = S.pct(num("on-b-rfs"));
  const treated = c.neo == null ? null : !!c.treated;
  const pre = treated ? "yp" : "p";
  const fmtPct = (x) => (x == null ? "–" : fmtN(x) + "%");
  const cciNoAge = c.cci.complete && c.cci.agePts != null ? c.cci.total - c.cci.agePts : null;
  const stageTxt = `${$("ct").value || "cT?"}${c.cn == null ? "N?" : c.cn ? "N+" : "N0"}`;

  // Dados reaproveitados (somente leitura)
  $("onReusePre").textContent = [`${c.age ?? "–"} ${t("years")}`, c.sexV ? (c.female ? "F" : "M") : "–", stageTxt,
    `${lc(t("histology"))}: ${lc(optText("hist"))}`, `CIS: ${lc(optText("cis"))}`, `${lc(t("hydro"))}: ${lc(optText("hydro"))}`,
    `LVI: ${lc(optText("lvi"))}`, `AA-CCI ${c.cci.complete ? c.cci.total : c.cci.min + "–" + c.cci.max}`].join(" · ");
  $("onReusePost").textContent = [`${t("sumNeo").charAt(0) + lc(t("sumNeo").slice(1))}: ${c.neo == null ? nd : lc(optText("neo"))}`, `${lc(t("histology"))}: ${lc(optText("hist"))}`].join(" · ");
  $("onPtPrefix").textContent = treated ? "(ypT)" : "";

  // Pré-op: valores para digitar na calculadora de Williams (UTMB)
  const ctv = $("ct").value;
  const ajcc = c.cn === true || ctv === "cT4b" ? "out" : ctv === "cT2" ? "II" : ctv === "cT3" || ctv === "cT4a" ? "III" : null;
  const wv = [`${t("age")}: ${c.age ?? "–"}`, `${t("sex")}: ${c.sexV ? lc(t(c.female ? "female" : "male")) : "–"}`,
    `${t("onStage")}: ${ajcc && ajcc !== "out" ? ajcc + " (" + stageTxt + ")" : stageTxt}`, `${t("onGrade")}: ${grade ? lc(optText("on-grade")) : "–"}`,
    `${lc(t("hydro"))}: ${lc(optText("hydro"))}`, `Charlson ${t("onNoAge")}: ${cciNoAge ?? "–"}`];
  const wWarn = [];
  if (ajcc === "out") wWarn.push(t("williamsOutStage"));
  if (c.age != null && c.age < 66) wWarn.push(t("williamsOutAge"));
  $("onWilliamsVals").textContent = `${t("valuesFor")}: ${wv.join(" · ")}.` + (wWarn.length ? " ⚠ " + wWarn.join(" ") : "");

  // Pós-op: intervalo diagnóstico–cirurgia, COBRA, resposta patológica, critério de alto risco
  const dDx = S.daysSince(dx), dSx = S.daysSince(sx);
  const interval = dDx != null && dSx != null && dDx >= dSx ? dDx - dSx : null;
  const cob = S.cobra({ age: c.age, pT, lnPos: lnp, lnRemoved: lnr });
  const lnInvalid = lnr != null && lnp != null && lnp > lnr;
  const nodeConflict = pN != null && lnp != null && (pN === 0) !== (lnp === 0);
  const grpCls = { low: "ok", intermediate: "warn", high: "bad" };
  $("onCobra").textContent = !cob.applicable ? "–" : cob.complete ? cob.score + " / 7" : `${cob.min}–${cob.max} / 7`;
  setPill($("onCobraPill"), !cob.applicable || !cob.group ? "na" : grpCls[cob.group],
    !cob.applicable ? t("cobraNa") : cob.group ? t("cobra_" + cob.group) : t("incomplete"));
  const cobTxt = [];
  if (cob.applicable) {
    const lnd = S.lymphNodeDensity(lnp, lnr);
    if (lnd != null) cobTxt.push(t("lndTxt", { x: fmt(lnd, 2) }));
    cobTxt.push(t("cobraHr"));
    if (treated) cobTxt.push(t("cobraNeo"));
  }
  $("onCobraTxt").textContent = cobTxt.join(" ");
  const resp = S.pathResponse({ treated, pT, pN });
  const hr = S.highRiskPathology({ treated, pT, pN });
  const pn = [];
  if (lnInvalid) pn.push("⚠ " + t("lnInvalid"));
  if (nodeConflict) pn.push("⚠ " + t("lnConflict"));
  if (interval != null) pn.push(t("intervalTxt", { n: interval }));
  if (resp) pn.push(t("resp_" + resp));
  if (hr === true) pn.push(t("highRiskPath"));
  if (margin === true) pn.push(t("marginPosNote"));
  $("onPostNote").textContent = pn.join(" ");
  const bv = [`${t("age")}: ${c.age ?? "–"}`, `${t("sex")}: ${c.sexV ? lc(t(c.female ? "female" : "male")) : "–"}`,
    `${t("onInterval")}: ${interval ?? "–"}`, `pT: ${pT ? (pT === "T0" ? "pT0" : "p" + pT) : "–"}`, `${lc(t("histology"))}: ${lc(optText("hist"))}`,
    `${t("onNodes")}: ${pN == null ? "–" : pN > 0 ? lc(t("nodesPos")) : lc(t("nodesNeg"))}`, `${t("onGrade")}: ${grade ? lc(optText("on-grade")) : "–"}`];
  const bochnerNa = treated === true || ["nivo", "chemo"].includes(adj);
  $("onBochnerVals").textContent = `${t("valuesFor")}: ${bv.join(" · ")}.` + (bochnerNa ? " ⚠ " + t("bochnerNa") : "");

  // Três dimensões
  const rk = (id) => S.pct(num(id));
  const nsSerious = rk("rk-serious"), nsDeath = rk("rk-death"), epr = rk("rk-epr");
  const postStarted = [pT, pN, lnr, lnp, margin, adj, ct2, sx, bRfs].some((x) => x != null && x !== "");
  const dims = [
    { k: t("dimSurg"), lines: [`ACS-NSQIP: ${lc(t("rkSerious").replace(" (%)", ""))} ${fmtPct(nsSerious)}, ${lc(t("rkDeath").replace(" (%)", ""))} ${fmtPct(nsDeath)}`],
      miss: nsSerious == null ? [t("nsqipTile")] : [] },
    { k: t("dimOnc"), lines: [
      `${t("oncPreShort")}: Williams ${lc(t("onWcss").replace(" (%)", ""))} ${fmtPct(wCss)} · ${stageTxt}${grade ? " " + lc(optText("on-grade")) : ""}${ct1 ? " · ctDNA " + lc(optText("on-ctdna1")) : ""}`,
      ...(postStarted ? [`${t("oncPostShort")}: ${pT ? pre + pT : pre + "T?"}${pN == null ? "N?" : "N" + pN} · COBRA ${$("onCobra").textContent.replace(" / ", "/")}${cob.group ? " (" + lc(t("cobra_" + cob.group)) + ")" : ""} · Bochner ${lc(t("onBrfs").replace(" (%)", ""))} ${bochnerNa ? lc(t("notApplicable")) : fmtPct(bRfs)}${hr ? " · " + t("highRiskShort") : ""}`] : []),
    ], miss: [
      ...(grade == null ? [t("onGrade")] : []), ...(wCss == null ? ["Williams"] : []),
      ...(postStarted ? [...(pT == null ? ["pT"] : []), ...(pN == null ? ["pN"] : []), ...(lnr == null ? [t("onLnr")] : []), ...(lnp == null && pN !== 0 ? [t("onLnp")] : []), ...(margin == null ? [t("onMargin")] : []), ...(bRfs == null && !bochnerNa ? ["Bochner"] : [])] : []),
    ] },
    { k: t("dimComp"), lines: [
      `AA-CCI ${c.cci.complete ? c.cci.total : c.cci.min + "–" + c.cci.max} · G8 ${c.g8.complete ? fmtN(c.g8.total) : fmtN(c.g8.min) + "–" + fmtN(c.g8.max)} · CFS ${c.cfs ?? "–"}`,
      `ePrognosis: ${lc(t("mortality"))} ${fmtPct(epr)} (${t("eprogShort")})`,
      `Williams: ${lc(t("onWos").replace(" (%)", ""))} ${fmtPct(wOs)} (${t("wosShort")})`,
    ], miss: [...(!c.cci.complete ? ["AA-CCI"] : []), ...(epr == null ? ["ePrognosis"] : []), ...(wOs == null ? ["Williams"] : [])] },
  ];
  const box = $("onDims"); box.innerHTML = "";
  for (const d of dims) {
    const e = document.createElement("div"); e.className = "dim";
    const k = document.createElement("span"); k.className = "k"; k.textContent = d.k; e.append(k);
    for (const l of d.lines) { const x = document.createElement("span"); x.className = "line"; x.textContent = l; e.append(x); }
    const st = document.createElement("span"); setPill(st, d.miss.length ? "na" : "ok", d.miss.length ? t("statusIncompleteShort") : t("informed")); e.append(st);
    if (d.miss.length) { const m = document.createElement("span"); m.className = "miss"; m.textContent = `${t("missingL")}: ${d.miss.join(", ")}`; e.append(m); }
    box.append(e);
  }

  // Linhas do resumo: só quando algum campo do módulo foi preenchido.
  const any = [...document.querySelectorAll("#p-onc input, #p-onc select")].some((e) => e.value !== "");
  if (!any) return [];
  const post = postStarted ? [
    `${pT ? pre + pT : pre + "T?"}${pN == null ? "N?" : "N" + pN}`,
    `${t("onLnShort")} ${lnp ?? "?"}/${lnr ?? "?"}`,
    `${lc(t("onMargin"))} ${margin == null ? nd : lc(t(margin ? "marginPos" : "marginNeg"))}`,
    ...(resp ? [lc(t("respShort_" + resp))] : []),
    `COBRA ${$("onCobra").textContent.replace(" / ", "/")}${cob.group ? " (" + lc(t("cobra_" + cob.group)) + ")" : ""}`,
    `Bochner/IBCNC ${lc(t("onBrfs").replace(" (%)", ""))} ${bochnerNa ? lc(t("notApplicable")) : fmtPct(bRfs)}`,
    ...(hr ? [t("highRiskShort")] : []),
    `${lc(t("onAdj"))}: ${adj ? lc(optText("on-adj")) : nd}`,
    `ctDNA ${ct2 ? lc(optText("on-ctdna2")) : nd}`,
  ].join(" · ") : t("notFilled");
  return [
    t("sumOnc"),
    `- ${t("dimSurg")}: ${dims[0].lines[0]}`,
    `- ${t("dimOnc")} (${t("oncPreShort")}): Williams ${lc(t("onWcss").replace(" (%)", ""))} ${fmtPct(wCss)} · ${grade ? lc(optText("on-grade")) : t("onGrade").toLowerCase() + " " + nd} · ctDNA ${ct1 ? lc(optText("on-ctdna1")) : nd}`,
    `- ${t("dimOnc")} (${t("oncPostShort")}): ${post}`,
    `- ${t("dimComp")}: ${dims[2].lines.join(" · ")}`,
    ...(dims.some((d) => d.miss.length) ? [`- ${t("missingL")}: ${dims.flatMap((d) => d.miss).filter((x, i, a) => a.indexOf(x) === i).join(", ")}`] : []),
    t("oncSumLimit"), "",
  ];
}

// Versão formatada do resumo (texto justificado, títulos em negrito). A cópia continua em texto simples.
function renderSummaryDoc(lines, complete, cards) {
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
  lines.forEach((line, i) => {
    if (i === 0) { add("p", "sdtitle").textContent = line; return; }
    if (i === 1) { add("p", "sdmeta").textContent = line; return; }
    if (i === 2 && !complete) { labelled(add("p", "sdwarn"), line); return; }
    if (!line) { list = null; return; }
    const head0 = complete ? 3 : 4; // linha do paciente; a seguinte são os cartões
    if (i === head0) { add("p", "sdpt").textContent = line; return; }
    if (i === head0 + 1) {
      const g = add("div", "sdcards");
      for (const c of cards) {
        const e = document.createElement("div"); e.className = "sdcard";
        const k = document.createElement("span"); k.className = "k"; k.textContent = c.k;
        const v = document.createElement("span"); v.className = "v " + c.c; v.textContent = c.v;
        const d = document.createElement("span"); d.className = "d"; d.textContent = c.d;
        e.append(k, v, d); g.append(e);
      }
      return;
    }
    if (line.startsWith("☐ ")) {
      if (!list) list = add("ul", "sdplan");
      const li = document.createElement("li"); const b = document.createElement("span"); b.className = "box"; b.setAttribute("aria-hidden", "true");
      li.append(b, line.slice(2)); list.append(li); return;
    }
    if (line.startsWith("- ")) { if (!list) list = add("ul"); const li = document.createElement("li"); labelled(li, line.slice(2), true); list.append(li); return; }
    list = null;
    if (line === line.toUpperCase() && !line.includes(":")) { add("p", "sdhead").textContent = line; return; }
    const prev = lines[i - 1];
    labelled(add("p", i >= lines.length - 2 ? "sdfoot" : prev === t("sumConclusion") ? "sdconc" : ""), line);
  });
}

// ---------- Eventos ----------
document.addEventListener("input", (e) => { if (e.target.id !== "lang") update(); });
document.addEventListener("change", (e) => { if (e.target.id !== "lang") update(); });
document.addEventListener("click", (e) => {
  const f = e.target.closest("[data-fill]"); if (!f) return;
  f.dataset.fill.split(" ").forEach(fillAbsent); update();
});
document.querySelectorAll('[role="tab"]').forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll('[role="tab"]').forEach((x) => { x.setAttribute("aria-selected", x === b); $(x.dataset.p).hidden = x !== b; });
}));
$("copyBtn").addEventListener("click", () => {
  const selAll = () => { const r = document.createRange(); r.selectNodeContents($("sumDoc")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); $("copyMsg").textContent = t("selected"); };
  try { navigator.clipboard.writeText($("sumTxt").textContent).then(() => { $("copyMsg").textContent = t("copied"); }, selAll); } catch (e) { selAll(); }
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
langSel.value = startLang;
document.querySelectorAll(".oncOnly").forEach((e) => { e.hidden = !ONCO; });
applyLang(startLang);
loadPatient(EXAMPLE);

if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
