const TARGET_DISCOUNT_RATE = 0.3;
const PRICE_ROUNDING_STEP = 500;

/**
 * Returns display-only course pricing. `course.price` remains the actual
 * enrollment/payment amount. An explicit originalPrice is shown only when it
 * is greater than the current price; older courses receive a stable estimated
 * reference price based on a roughly 30% markdown, rounded up to ₦500.
 * Free courses never receive a crossed-out price.
 */
export function getCoursePricing(course) {
  const rawPrice = course?.price;
  const currentPrice = Number(rawPrice);
  const hasPrice = rawPrice !== null && rawPrice !== undefined && rawPrice !== "";

  if (!hasPrice || !Number.isFinite(currentPrice) || currentPrice <= 0) {
    return {
      currentPrice: Number.isFinite(currentPrice) && currentPrice > 0 ? currentPrice : 0,
      originalPrice: null,
      discountAmount: 0,
      discountPercent: 0,
      isFree: true,
    };
  }

  const explicitOriginal = Number(course?.originalPrice);
  const originalPrice = Number.isFinite(explicitOriginal) && explicitOriginal > currentPrice
    ? explicitOriginal
    : Math.max(
        currentPrice + PRICE_ROUNDING_STEP,
        Math.ceil((currentPrice / (1 - TARGET_DISCOUNT_RATE)) / PRICE_ROUNDING_STEP) * PRICE_ROUNDING_STEP,
      );
  const discountAmount = originalPrice - currentPrice;
  const discountPercent = Math.round((discountAmount / originalPrice) * 100);

  return {
    currentPrice,
    originalPrice,
    discountAmount,
    discountPercent,
    isFree: false,
  };
}

export function formatNaira(amount) {
  return `₦${Number(amount).toLocaleString("en-NG", { maximumFractionDigits: 0 })}`;
}
