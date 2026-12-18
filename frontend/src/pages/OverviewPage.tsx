import { useCallback, useEffect, useState } from 'react'
import { StatusCard } from '../components/StatusCard'
import { checkHealth, HealthApiError } from '../services/api'
import { dashboardApi } from '../services/healopsApi'
import type { DashboardSummary } from '../types'
import type { HealthResponse } from '../types/health'

type OverviewPageProps = {
  refreshSignal: number
  onNavigate: (page: 'servers' | 'incidents' | 'recovery') => void
}

export function OverviewPage({ refreshSignal, onNavigate }: OverviewPageProps) {
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [healthError, setHealthError] = useState<string | null>(null)
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    try {
      const [hRes, sRes] = await Promise.all([
        checkHealth(signal).catch((err: unknown) => {
          if (err instanceof HealthApiError) {
            setHealthError(err.message)
            return err.healthResponse ?? null
          }
          setHealthError(err instanceof Error ? err.message : 'Health check failed')
          return null
        }),
        dashboardApi.summary(signal),
      ])
      if (!signal?.aborted) {
        if (hRes) {
          setHealth(hRes)
          if (hRes.status === 'healthy') setHealthError(null)
        }
        setSummary(sRes)
      }
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadData(controller.signal)
    return () => controller.abort()
  }, [loadData, refreshSignal])

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">Infrastructure & Control Plane</h2>
          <p className="mt-1 text-sm text-slate-400">
            Live fleet summary, service health, active incidents, and recovery status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="rounded-lg bg-cyan-300 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-200 disabled:opacity-60"
        >
          {loading ? 'Refreshing…' : 'Refresh overview'}
        </button>
      </div>

      {healthError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-sm text-rose-100"
        >
          {healthError}
        </div>
      )}

      <section className="grid gap-4 md:grid-cols-3">
        <StatusCard
          title="Backend API"
          value={health ? 'Online' : loading ? 'Checking' : 'Unavailable'}
          detail="GET /api/health"
          tone={health ? 'healthy' : loading ? 'pending' : 'unhealthy'}
          icon="api"
        />
        <StatusCard
          title="PostgreSQL"
          value={
            health?.database === 'available'
              ? 'Available'
              : health?.database === 'unavailable'
                ? 'Unavailable'
                : 'Checking'
          }
          detail="Persistent telemetry & state store"
          tone={
            health?.database === 'available'
              ? 'healthy'
              : health?.database === 'unavailable'
                ? 'unhealthy'
                : 'pending'
          }
          icon="database"
        />
        <StatusCard
          title="HealOps Engine"
          value={health?.status === 'healthy' ? 'Healthy' : loading ? 'Checking' : 'Degraded'}
          detail="Monitoring & self-healing worker"
          tone={health?.status === 'healthy' ? 'healthy' : loading ? 'pending' : 'unhealthy'}
          icon="application"
        />
      </section>

      {summary && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <button
              type="button"
              onClick={() => onNavigate('servers')}
              className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-4 text-left hover:border-white/[0.15]"
            >
              <p className="text-xs text-slate-400">Total Servers</p>
              <p className="mt-2 text-2xl font-semibold text-white">{summary.total_servers}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                {summary.unknown_servers} unknown
              </p>
            </button>
            <div className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-4">
              <p className="text-xs text-slate-400">Online</p>
              <p className="mt-2 text-2xl font-semibold text-emerald-300">
                {summary.online_servers}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Healthy SSH telemetry</p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-4">
              <p className="text-xs text-slate-400">Offline / Degraded</p>
              <p className="mt-2 text-2xl font-semibold text-rose-300">
                {summary.offline_servers + summary.degraded_servers}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {summary.offline_servers} offline · {summary.degraded_servers} degraded
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('incidents')}
              className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-4 text-left hover:border-white/[0.15]"
            >
              <p className="text-xs text-slate-400">Open Incidents</p>
              <p className="mt-2 text-2xl font-semibold text-amber-300">
                {summary.open_incidents}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {summary.critical_incidents} critical
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('recovery')}
              className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-4 text-left hover:border-white/[0.15]"
            >
              <p className="text-xs text-slate-400">Pending Approvals</p>
              <p className="mt-2 text-2xl font-semibold text-cyan-300">
                {summary.pending_approvals}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {summary.recoveries_24h} recoveries (24h)
              </p>
            </button>
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-5">
              <p className="text-xs font-medium text-slate-400">Fleet Average Utilization</p>
              <div className="mt-4 space-y-3">
                {[
                  { label: 'CPU', val: summary.avg_cpu_pct, color: 'bg-cyan-300' },
                  { label: 'Memory', val: summary.avg_memory_pct, color: 'bg-emerald-400' },
                  { label: 'Disk', val: summary.avg_disk_pct, color: 'bg-amber-300' },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-300">{item.label}</span>
                      <span className="font-mono text-slate-200">{item.val.toFixed(1)}%</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-white/[0.06]">
                      <div
                        className={`h-2 rounded-full ${item.color}`}
                        style={{ width: `${Math.min(100, item.val)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-5 lg:col-span-2">
              <p className="text-xs font-medium text-slate-400">Recent Activities</p>
              <div className="mt-3 divide-y divide-white/[0.05]">
                {summary.recent_activities.length === 0 ? (
                  <p className="py-4 text-xs text-slate-500">No activity recorded yet.</p>
                ) : (
                  summary.recent_activities.slice(0, 7).map((act) => (
                    <div key={act.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <span className="mr-2 rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] uppercase text-cyan-200">
                          {act.category}
                        </span>
                        <span className="text-slate-200">{act.message}</span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-slate-500">
                        {new Date(act.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
