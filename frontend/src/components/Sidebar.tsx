import type { ReactNode } from 'react'

type NavigationItem = {
  label: string
  icon: ReactNode
  active?: boolean
}

const navigationItems: NavigationItem[] = [
  {
    label: 'Overview',
    active: true,
    icon: (
      <>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.4" />
        <rect x="13.5" y="3.5" width="7" height="4" rx="1.4" />
        <rect x="13.5" y="10.5" width="7" height="10" rx="1.4" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.4" />
      </>
    ),
  },
  {
    label: 'Servers',
    icon: (
      <>
        <rect x="3.5" y="3.5" width="17" height="7" rx="2" />
        <rect x="3.5" y="13.5" width="17" height="7" rx="2" />
        <path d="M7 7h.01M7 17h.01M11 7h6M11 17h6" />
      </>
    ),
  },
  {
    label: 'Monitoring',
    icon: (
      <>
        <path d="M3 12h4l3-7 4 14 3-7h4" />
      </>
    ),
  },
  {
    label: 'Incidents',
    icon: (
      <>
        <path d="m12 3 9 16H3l9-16Z" />
        <path d="M12 9v4m0 3h.01" />
      </>
    ),
  },
  {
    label: 'Recovery',
    icon: (
      <>
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M6.1 9a7 7 0 0 1 11.6-2L20 12M4 12l2.3 5a7 7 0 0 0 11.6-2" />
      </>
    ),
  },
  {
    label: 'Settings',
    icon: (
      <>
        <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
        <path d="m19.4 15 .1.1a1.8 1.8 0 0 1-2.5 2.5l-.1-.1a1.8 1.8 0 0 0-3 .9v.2a1.8 1.8 0 0 1-3.6 0v-.2a1.8 1.8 0 0 0-3-.9l-.1.1a1.8 1.8 0 0 1-2.5-2.5l.1-.1a1.8 1.8 0 0 0-.9-3h-.2a1.8 1.8 0 0 1 0-3.6h.2a1.8 1.8 0 0 0 .9-3l-.1-.1a1.8 1.8 0 0 1 2.5-2.5l.1.1a1.8 1.8 0 0 0 3-.9v-.2a1.8 1.8 0 0 1 3.6 0v.2a1.8 1.8 0 0 0 3 .9l.1-.1a1.8 1.8 0 0 1 2.5 2.5l-.1.1a1.8 1.8 0 0 0 .9 3h.2a1.8 1.8 0 0 1 0 3.6h-.2a1.8 1.8 0 0 0-.9 3Z" />
      </>
    ),
  },
]

export function Sidebar() {
  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-white/[0.07] bg-[#0b0f16] px-4 py-4 lg:min-h-screen lg:w-64 lg:border-r lg:border-b-0 lg:px-5 lg:py-6">
      <a
        className="flex w-fit items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
        href="/"
        aria-label="HealOps overview"
      >
        <span className="grid size-9 place-items-center rounded-xl bg-cyan-300 text-slate-950 shadow-[0_0_24px_rgba(103,232,249,0.14)]">
          <svg
            aria-hidden="true"
            className="size-5"
            viewBox="0 0 24 24"
            fill="none"
          >
            <path
              d="M12 3v18M3 12h18M5.64 5.64l12.72 12.72m0-12.72L5.64 18.36"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.8"
            />
            <circle cx="12" cy="12" r="3" fill="currentColor" />
          </svg>
        </span>
        <span>
          <span className="block text-sm font-semibold tracking-wide text-white">
            HealOps
          </span>
          <span className="mt-0.5 block text-[10px] tracking-[0.16em] text-slate-500 uppercase">
            Infrastructure
          </span>
        </span>
      </a>

      <p className="mb-2 mt-7 hidden px-3 text-[10px] font-semibold tracking-[0.16em] text-slate-600 uppercase lg:block">
        Workspace
      </p>
      <nav
        aria-label="Main navigation"
        className="nav-scrollbar mt-4 flex gap-1 overflow-x-auto pb-0.5 lg:mt-0 lg:flex-col lg:overflow-visible"
      >
        {navigationItems.map((item) => (
          <button
            key={item.label}
            type="button"
            aria-current={item.active ? 'page' : undefined}
            aria-disabled={!item.active}
            disabled={!item.active}
            title={
              item.active
                ? item.label
                : `${item.label} is not available in Phase 1`
            }
            className={`inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition lg:w-full ${
              item.active
                ? 'bg-cyan-300/[0.09] text-cyan-200'
                : 'cursor-not-allowed text-slate-600'
            }`}
          >
            <svg
              aria-hidden="true"
              className="size-[17px] shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.6"
            >
              {item.icon}
            </svg>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="mt-auto hidden rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 lg:block">
        <div className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-cyan-300" />
          <p className="text-xs font-medium text-slate-300">Phase 1</p>
        </div>
        <p className="mt-2 text-[11px] leading-5 text-slate-500">
          Health checks are available. Automation features are not enabled.
        </p>
      </div>
    </aside>
  )
}
