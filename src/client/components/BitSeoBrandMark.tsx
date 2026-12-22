import { BRAND } from "@/shared/brand";

interface BitSeoBrandMarkProps {
  subtitle?: string;
}

/**
 * Isolated BitSEO brand lockup: geometric optical-signal prism + crisp wordmark.
 */
export function BitSeoBrandMark({ subtitle }: BitSeoBrandMarkProps) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="26"
          height="26"
          rx="6"
          className="fill-emerald-950 stroke-emerald-500/40"
          strokeWidth="1.25"
        />
        <path
          d="M7 19.5L12.5 9L16.5 16L21 8.5"
          className="stroke-emerald-400"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="21" cy="8.5" r="2.1" className="fill-amber-300" />
      </svg>
      <div className="flex items-baseline gap-2">
        <span className="text-[15px] font-semibold tracking-[-0.025em] text-foreground">
          {BRAND.name}
        </span>
        {subtitle ? (
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
            {subtitle}
          </span>
        ) : null}
      </div>
    </div>
  );
}
