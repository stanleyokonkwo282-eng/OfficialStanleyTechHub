import { test } from "node:test";
import assert from "node:assert/strict";
import { getCoursePricing, formatNaira } from "../src/utils/coursePricing.js";

test("sale price stays exact while a stable estimated list price is calculated", () => {
  const pricing = getCoursePricing({ price: 10000 });
  assert.equal(pricing.currentPrice, 10000);
  assert.equal(pricing.originalPrice, 14500);
  assert.equal(pricing.discountAmount, 4500);
  assert.equal(pricing.discountPercent, 31);
});

test("estimates are rounded up to readable 500-naira increments", () => {
  assert.equal(getCoursePricing({ price: 5000 }).originalPrice, 7500);
  assert.equal(getCoursePricing({ price: 4500 }).originalPrice, 6500);
  assert.equal(getCoursePricing({ price: 3500 }).originalPrice, 5000);
});

test("a valid explicit original price takes precedence over the estimate", () => {
  const pricing = getCoursePricing({ price: 10000, originalPrice: 20000 });
  assert.equal(pricing.currentPrice, 10000);
  assert.equal(pricing.originalPrice, 20000);
  assert.equal(pricing.discountAmount, 10000);
  assert.equal(pricing.discountPercent, 50);
});

test("invalid or lower original prices fall back to the estimate", () => {
  assert.equal(getCoursePricing({ price: 10000, originalPrice: 8000 }).originalPrice, 14500);
  assert.equal(getCoursePricing({ price: 10000, originalPrice: 10000 }).originalPrice, 14500);
});

test("free and missing-price courses do not receive a crossed-out price", () => {
  for (const course of [{ price: 0 }, {}, { price: "" }, { price: "not-a-number" }]) {
    const pricing = getCoursePricing(course);
    assert.equal(pricing.isFree, true);
    assert.equal(pricing.originalPrice, null);
    assert.equal(pricing.discountAmount, 0);
  }
});

test("currency display is formatted in NGN without changing the numeric sale price", () => {
  assert.equal(formatNaira(10000), "₦10,000");
  assert.equal(getCoursePricing({ price: "10000" }).currentPrice, 10000);
});
