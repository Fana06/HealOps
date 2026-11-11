type StatusTone = 'healthy' | 'unhealthy' | 'pending' | 'unknown'
type StatusIcon = 'api' | 'database' | 'application'

type StatusCardProps = {
  title: string
  value: string
  detail: string
  tone: StatusTone
  icon: StatusIcon
}

const toneStyles: Record<StatusTone, { dot: string; text: string }> = {
  healthy: {
    dot: 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.45)]',
    text: 'text-emerald-300',
  },
  unhealthy: {
    dot: 'bg-rose-400',
    text: 'text-rose-300',
  },
  pending: {
    dot: 'animate-pulse bg-slate-400',
    text: 'text-slate-300',
  },
  unknown: {
    dot: 'bg-slate-600',
    text: 'text-slate-400',
  },
}

const iconPaths: Record<StatusIcon, string> = {
  api: 'M12 3v18M3 12h18M7 7l10 10M17 7 7 17',
  database:
    'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3Zm0 0v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6m-14 6c0 1.7 3.1 3 7 3s7-1.3 7-3',
  application:
    'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
}

export function StatusCard({
  title,
  value,
  detail,
  tone,
  icon,
}: StatusCardProps) {
  const styles = toneStyles[tone]

  return (
    <article className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-5 transition-colors hover:border-white/[0.12]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-400">{title}</p>
          <p
            className={`mt-4 text-2xl font-semibold tracking-tight ${styles.text}`}
            aria-live="polite"
          >
            {value}
          </p>
        </div>
        <span className="grid size-9 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-slate-400">
          <svg
            aria-hidden="true"
            className="size-[17px]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.6"
          >
            <path d={iconPaths[icon]} />
          </svg>
        </span>
      </div>
      <div className="mt-5 flex items-center gap-2 border-t border-white/[0.06] pt-3.5">
        <span className={`size-1.5 shrink-0 rounded-full ${styles.dot}`} />
        <p className="truncate text-[11px] text-slate-500">{detail}</p>
      </div>
    </article>
  )
}
