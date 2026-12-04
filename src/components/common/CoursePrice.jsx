import { formatNaira, getCoursePricing } from "../../utils/coursePricing";

const SIZE_STYLES = {
  sm: { original: "text-xs", sale: "text-lg", badge: "text-[9px]" },
  md: { original: "text-sm", sale: "text-xl", badge: "text-[10px]" },
  lg: { original: "text-sm", sale: "text-3xl", badge: "text-[10px]" },
};

export default function CoursePrice({ course, size = "md", className = "" }) {
  const pricing = getCoursePricing(course);
  const styles = SIZE_STYLES[size] || SIZE_STYLES.md;

  if (pricing.isFree) {
    return <span className={`font-bold text-emerald-400 ${styles.sale} ${className}`}>Free</span>;
  }

  return (
    <div className={`flex flex-col items-start gap-0.5 ${className}`} aria-label={`Sale price ${formatNaira(pricing.currentPrice)}`}>
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-[9px] font-semibold uppercase tracking-wide text-zinc-500">List</span>
        <del className={`${styles.original} font-medium text-zinc-400 decoration-zinc-400`} aria-label={`List price ${formatNaira(pricing.originalPrice)}`}>
          {formatNaira(pricing.originalPrice)}
        </del>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className={`${styles.sale} font-black text-emerald-400`}>
          {formatNaira(pricing.currentPrice)}
        </span>
        <span className={`${styles.badge} rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 font-extrabold uppercase tracking-wide text-amber-300`}>
          {pricing.discountPercent}% off
        </span>
      </div>
    </div>
  );
}
