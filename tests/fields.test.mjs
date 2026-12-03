import test from "node:test";
import assert from "node:assert/strict";
import { readNumber, roundWithinBand, roundWithCutoff } from "../js/fields.js";
import { renalZone } from "../js/scores.js";

const field = (value, flags = {}) => ({
  value,
  valueAsNumber: value === "" ? NaN : Number(value),
  validity: flags,
});

test("campos numéricos distinguem ausência, entrada inválida e zero válido", () => {
  assert.deepEqual(readNumber(field("")), { value: null, raw: "", invalid: false });
  assert.deepEqual(readNumber(field("", { badInput: true })), { value: null, raw: "", invalid: true });
  assert.deepEqual(readNumber(field("0")), { value: 0, raw: "0", invalid: false });
  assert.deepEqual(readNumber(field("0"), true), { value: null, raw: "0", invalid: true });
  assert.deepEqual(readNumber(field("-1", { rangeUnderflow: true })), { value: null, raw: "-1", invalid: true });
  assert.deepEqual(readNumber(field("101", { rangeOverflow: true })), { value: null, raw: "101", invalid: true });
  assert.deepEqual(readNumber(field("Infinity")), { value: null, raw: "Infinity", invalid: true });
  assert.deepEqual(readNumber(field("59.50", { stepMismatch: true })), { value: 59.5, raw: "59.50", invalid: false });
});

test("arredondamento da apresentação preserva o lado dos limiares", () => {
  assert.equal(roundWithinBand(39.5, 0, renalZone), "39.5");
  assert.equal(roundWithinBand(59.5, 0, renalZone), "59.5");
  assert.equal(roundWithinBand(60, 0, renalZone), "60");
  assert.equal(roundWithinBand(57.27, 0, renalZone), "57");
  assert.equal(roundWithinBand(6.359, 2, (value) => value < 6.36), "6.359");
});

test("PMI e corte mantêm a ordem e não parecem iguais quando diferem", () => {
  assert.deepEqual(roundWithCutoff(6.363, 6.364, 2), ["6.363", "6.364"]);
  assert.deepEqual(roundWithCutoff(6.364, 6.363, 2), ["6.364", "6.363"]);
  assert.deepEqual(roundWithCutoff(6.364, 6.364, 2), ["6.36", "6.36"]);
  assert.deepEqual(roundWithCutoff(5.78, 6.36, 2), ["5.78", "6.36"]);
});
