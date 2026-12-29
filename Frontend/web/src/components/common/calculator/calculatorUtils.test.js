import test from "node:test";
import assert from "node:assert/strict";
import { initial, press, businessResult } from "./calculatorUtils.js";

const calculate = keys => Array.from(keys).reduce(press, initial).display;

test("keypad supports decimal arithmetic, corrections and percentages", () => {
  assert.equal(calculate("0.1+0.2="), "0.3");
  assert.equal(calculate("200−10%="), "180");
  assert.equal(calculate("200×15%="), "30");
  assert.equal(calculate("12⌫5÷3="), "5");
  assert.throws(() => calculate("8÷0="), /zero/);
});

test("GST can be added or removed and discounts and margins use separate bases", () => {
  assert.equal(businessResult("GST", "100", "18", false).value, "118.00");
  assert.equal(businessResult("GST", "118", "18", true).value, "100.00");
  assert.equal(businessResult("Discount", "400", "25").value, "300.00");
  assert.equal(businessResult("Margin", "75", "100").value, "25.00");
  assert.throws(() => businessResult("Margin", "100", "0"));
  assert.throws(() => businessResult("Discount", "100", "101"));
});
