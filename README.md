# CystoRisk

Preoperative decision support for radical cystectomy, for urologists and oncologists.
Apoio à decisão pré-operatória na cistectomia radical, para urologistas e oncologistas.

> **Not a medical device.** CystoRisk supports a shared decision and does not replace the multidisciplinary team's judgement.

## What it does

| Step | Tools | Source |
|---|---|---|
| Patient | Name and date of birth (optional; age is then calculated), age, sex, weight, height, creatinine, albumin, haemoglobin (WHO anaemia), ECOG, ASA, cT/cN, histology, CIS, prostatic urethra/bladder neck, hydronephrosis, LVI; smoking, prior abdominal surgery, prior pelvic RT, family support, patient preference. BMI and Cockcroft-Gault CrCl are calculated. | Cockcroft & Gault, *Nephron* 1976 |
| Frailty | G8 (≤ 14 vulnerable), MNA-SF, Clinical Frailty Scale, grip strength, psoas muscle index at L3 (both sides required, CT date) | Bellera, *Ann Oncol* 2012 · Kaiser, *J Nutr Health Aging* 2009 · Rockwood, *CMAJ* 2005 · Cruz-Jentoft (EWGSOP2), *Age Ageing* 2019 · Hamaguchi, *Nutrition* 2016 |
| Cisplatin and neoadjuvant | Galsky criteria (ECOG ≥ 2, CrCl < 60, hearing loss ≥ 2, neuropathy ≥ 2, NYHA ≥ III), renal grey zone 40–59 mL/min, optional measured CrCl; preoperative systemic treatment, last dose and toxicities | Galsky, *J Clin Oncol* 2011 · EAU · AUA/ASCO/ASTRO/SUO |
| Urinary diversion | CABEM score (overlap bands at 2 and 4) with hierarchical age-adjusted Charlson (current bladder cancer not counted), contraindications to continent diversion, neobladder requirements, combined suggestion | Korkes, *JCO Glob Oncol* 2021 · Charlson 1987/1994 · EAU · Hautmann (ICUD-EAU), *Eur Urol* 2013 · NCCN |
| Surgical risk | Links to ACS-NSQIP and ePrognosis; results are entered by hand (their models are not public) | riskcalculator.facs.org · eprognosis.ucsf.edu |
| Oncological risk (**beta, off by default**; turn on with `?onco=1`) | Three separate dimensions – surgical (ACS-NSQIP), oncological and competing (AA-CCI, ePrognosis) – with no combined score. Optional pre-op block (grade, TURBT date, ctDNA; Williams 5-year cancer-specific and overall survival entered by hand) and post-op block (pT/ypT, pN, nodes removed/positive, margins, adjuvant treatment, ctDNA). COBRA score calculated (age, pT, lymph node density; simplified groups 0–1 / 2–4 / 5–7); pathological response after neoadjuvant therapy; CheckMate 274 high-risk pathology flag; Bochner/IBCNC 5-year recurrence-free probability entered by hand. ctDNA is informative only. Nomograms predate perioperative immunotherapy and may overestimate risk. | Williams, *Urology* 2017 · Bochner (IBCNC), *J Clin Oncol* 2006 · Welty, *Cancer* 2017 · Muilwijk, *BJU Int* 2020 · Bajorin, *N Engl J Med* 2021 |
| Summary | One-page text for the medical record or the tumour board: version and assessment date, objective preoperative conclusion and an optimisation (prehabilitation) plan | |

Languages: Português (Brasil), English, Español.
No patient data is stored or sent anywhere: everything, including the patient's name and date of birth, stays in memory in the browser tab and is cleared when the page is closed or reloaded. Only the chosen language is remembered.

## Missing data

Every clinical item has three states: present, absent and **not assessed**. Nothing left blank is treated as normal. Scores report a range (min–max) while items are missing and only classify when the result no longer depends on them; the summary is marked **incomplete assessment** until the essential data are filled in. Cisplatin eligibility is never shown without a creatinine clearance.

## Run locally

It is a static site with no build step.

```sh
npm start        # serves on http://localhost:8000
npm test         # unit tests for every score and for the translations
```

## Publish

Enable **GitHub Pages** (Settings → Pages → Deploy from branch → `main` / root). The app is then installable on phones from the browser ("Add to Home screen") and works offline after the first visit.

## Structure

- `js/scores.js` – all clinical logic as pure functions, each citing its source. Tested in `tests/scores.test.mjs`.
- `js/i18n.js` – interface text in pt, en and es.
- `js/app.js` – interface.
- `sw.js`, `manifest.webmanifest`, `icons/` – installable app (PWA).

## Licensing notes

- MNA® is a trademark of Société des Produits Nestlé S.A. Permission for use in software should be requested at mna-elderly.com.
- CABEM was published under CC BY-NC-ND 4.0 (Korkes et al., 2021).
