import { useCallback, useEffect, useState } from 'react'
import { monitoringApi } from '../services/healopsApi'
import type { ServerMonitoringOverview } from '../types'

type MonitoringPageProps = {
  refreshSignal: number
  onSelectServer: (serverId: number) => void
}

export function MonitoringPage({ refreshSignal, onSelectServer }: MonitoringPageProps) {
  const [rows, setRows] = useState<ServerMonitoringOverview[]>([])
  const [envFilter, setEnvFilter] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setRows(await monitoringApi.overview())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, refreshSignal])

  const filtered = envFilter ? rows.filter((r) => r.environment === envFilter) : rows

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">Live Fleet Observability</h2>
          <p className="mt-1 text-sm text-slate-400">
            Real-time CPU, RAM, Disk, Load, and Uptime comparison across servers.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value)}
            className="rounded-lg border border-white/[0.08] bg-[#0e131c] px-3 py-2 text-xs text-slate-200"
          >
            <option value="">All environments</option>
            <option value="production">Production</option>
            <option value="staging">Staging</option>
            <option value="development">Development</option>
            <option value="testing">Testing</option>
          </select>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-lg border border-white/[0.1] px-3 py-2 text-xs text-slate-200 hover:bg-white/[0.05]"
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((item) => {
          const m = item.latest_metric
          return (
            <div
              key={item.server_id}
              className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectServer(item.server_id)}
                    className="text-sm font-semibold text-cyan-200 hover:underline"
                  >
                    {item.server_name}
                  </button>
                  <p className="text-[11px] text-slate-500">
                    {item.ip_address} · {item.environment}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] capitalize ${
                    item.status === 'online'
                      ? 'bg-emerald-400/15 text-emerald-300'
                      : item.status === 'degraded'
                        ? 'bg-amber-400/15 text-amber-300'
                        : item.status === 'offline'
                          ? 'bg-rose-400/15 text-rose-300'
                          : 'bg-slate-400/15 text-slate-300'
                  }`}
                >
                  {item.status}
                </span>
              </div>

              {m ? (
                <div className="mt-4 space-y-2.5 text-xs">
                  {[
                    { label: 'CPU', val: m.cpu_usage_pct, bar: 'bg-cyan-300' },
                    { label: 'RAM', val: m.memory_usage_pct, bar: 'bg-emerald-400' },
                    { label: 'Disk', val: m.disk_usage_pct, bar: 'bg-amber-300' },
                  ].map((g) => (
                    <div key={g.label}>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">{g.label}</span>
                        <span className="font-mono text-slate-200">{g.val.toFixed(1)}%</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-white/[0.06]">
                        <div
                          className={`h-1.5 rounded-full ${g.bar}`}
                          style={{ width: `${Math.min(100, g.val)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                  <div className="flex justify-between pt-2 text-[11px] text-slate-400">
                    <span>Load: {m.load_1m.toFixed(2)}</span>
                    <span>Uptime: {Math.floor(m.uptime_seconds / 3600)}h</span>
                  </div>
                </div>
              ) : (
                <p className="mt-5 text-xs text-slate-500">No metrics collected yet.</p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
