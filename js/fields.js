// Number inputs use step for spinner increments; decimal measurements may fall between steps.
export function readNumber(field, positive = false) {
  const { badInput, rangeUnderflow, rangeOverflow } = field.validity;
  const raw = field.value;
  const value = field.valueAsNumber;
  const invalid = badInput || rangeUnderflow || rangeOverflow
    || (raw !== "" && (!Number.isFinite(value) || (positive && value <= 0)));
  return { value: invalid || raw === "" ? null : value, raw, invalid };
}

export function roundWithinBand(value, digits, classify) {
  const rounded = value.toFixed(digits);
  return classify(value) === classify(Number(rounded)) ? rounded : String(value);
}

export function roundWithCutoff(value, cutoff, digits) {
  const roundedValue = value.toFixed(digits);
  const roundedCutoff = cutoff.toFixed(digits);
  const order = (a, b) => a === b ? 0 : a < b ? -1 : 1;
  return order(Number(roundedValue), Number(roundedCutoff)) === order(value, cutoff)
    ? [roundedValue, roundedCutoff] : [String(value), String(cutoff)];
}
