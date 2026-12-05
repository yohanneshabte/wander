import { Link } from "@tanstack/react-router";
import { HEALTH_NOTICE } from "@/lib/health-notice";
import { cn } from "@/lib/utils";

export function HealthNotice({
  compact,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <aside
      aria-label={HEALTH_NOTICE.heading}
      className={cn("rounded-2xl bg-surface-2 px-4 py-3 shadow-[var(--shadow-border)]", className)}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        {HEALTH_NOTICE.heading}
      </p>
      {compact ? (
        <p className="mt-1 text-xs leading-relaxed text-muted">
          {HEALTH_NOTICE.short}{" "}
          <Link to="/guide" className="underline decoration-border">
            Read the full notice
          </Link>
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm font-medium text-wood">{HEALTH_NOTICE.summary}</p>
          <ul className="mt-2 list-disc pl-5 text-sm leading-relaxed text-muted">
            {HEALTH_NOTICE.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
