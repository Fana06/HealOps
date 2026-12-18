import { useCallback, useEffect, useState } from 'react'
import { MetricChart } from '../components/MetricChart'
import { useAuth } from '../context/AuthContext'
import { monitoringApi, recoveryApi, serversApi } from '../services/healopsApi'
import type { Server, ServerMetric } from '../types'

type ServerDetailPageProps = {
  serverId: number
  onBack: () => void
}

export function ServerDetailPage({ serverId, onBack }: ServerDetailPageProps) {
  const { user } = useAuth()
  const canOperate = user?.role === 'admin' || user?.role === 'operator'

  const [server, setServer] = useState<Server | null>(null)
  const [metrics, setMetrics] = useState<ServerMetric[]>([])
  const [range, setRange] = useState<'1h' | '6h' | '24h' | '7d'>('1h')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [srv, met] = await Promise.all([
        serversApi.get(serverId),
        monitoringApi.metrics(serverId, range),
      ])
      setServer(srv)
      setMetrics(met)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load server details')
    }
  }, [range, serverId])

  useEffect(() => {
    void load()
  }, [load])

  const triggerServiceRecovery = async (actionType: string, targetService: string) => {
    setMessage(null)
    setError(null)
    try {
      const exec = await recoveryApi.trigger({
        server_id: serverId,
        action_type: actionType,
        target_service: targetService,
      })
      setMessage(`Recovery '${actionType}' for ${targetService || 'host'}: ${exec.status}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recovery trigger failed')
    }
  }

  if (!server) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className="text-xs text-cyan-300 hover:underline">
          ← Back to servers
        </button>
        <p className="text-sm text-slate-400">{error || 'Loading server details…'}</p>
      </div>
    )
  }

  const latest = metrics.length > 0 ? metrics[metrics.length - 1] : null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button type="button" onClick={onBack} className="text-xs text-cyan-300 hover:underline">
            ← Back to servers
          </button>
          <h2 className="mt-2 text-xl font-semibold text-white">{server.name}</h2>
          <p className="text-xs text-slate-400">
            {server.hostname} · {server.ip_address}:{server.ssh_port} · {server.os_name}{' '}
            {server.os_version} ({server.architecture || 'arch unknown'})
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(['1h', '6h', '24h', '7d'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                range === r
                  ? 'bg-cyan-300 text-slate-950'
                  : 'border border-white/[0.08] text-slate-300 hover:bg-white/[0.05]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/10 px-4 py-3 text-xs text-cyan-100">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-xs text-rose-100">
          {error}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <MetricChart
          title="CPU Usage"
          data={metrics.map((m) => ({
            label: m.collected_at,
            value: m.cpu_usage_pct,
          }))}
          strokeColor="#67e8f9"
        />
        <MetricChart
          title="Memory Usage"
          data={metrics.map((m) => ({
            label: m.collected_at,
            value: m.memory_usage_pct,
          }))}
          strokeColor="#34d399"
        />
        <MetricChart
          title="Disk Usage"
          data={metrics.map((m) => ({
            label: m.collected_at,
            value: m.disk_usage_pct,
          }))}
          strokeColor="#fbbf24"
        />
        <MetricChart
          title="Network RX (MB)"
          unit=" MB"
          maxVal={10}
          data={metrics.map((m) => ({
            label: m.collected_at,
            value: Number((m.network_rx_bytes / (1024 * 1024)).toFixed(2)),
          }))}
          strokeColor="#a78bfa"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Services & Recovery</h3>
            {canOperate && (
              <button
                type="button"
                onClick={() => void triggerServiceRecovery('collect_diagnostics', '')}
                className="rounded border border-white/[0.1] px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/[0.06]"
              >
                Collect Diagnostics
              </button>
            )}
          </div>

          <div className="mt-4 space-y-2">
            {server.managed_services.map((svc) => {
              const status = latest?.services_status?.[svc] ?? 'unknown'
              return (
                <div
                  key={svc}
                  className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#090c12] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-mono text-white">{svc}</span>
                    <span className="ml-2 rounded bg-cyan-400/10 px-1.5 py-0.5 text-[10px] text-cyan-200">
                      managed
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={
                        status === 'active'
                          ? 'text-emerald-300'
                          : status === 'unknown'
                            ? 'text-slate-400'
                            : 'text-rose-300'
                      }
                    >
                      {status}
                    </span>
                    {canOperate && (
                      <>
                        <button
                          type="button"
                          onClick={() => void triggerServiceRecovery('fetch_logs', svc)}
                          className="rounded border border-white/[0.1] px-2 py-0.5 text-[11px] text-slate-300"
                        >
                          Logs
                        </button>
                        <button
                          type="button"
                          onClick={() => void triggerServiceRecovery('restart_service', svc)}
                          className="rounded border border-amber-400/30 px-2 py-0.5 text-[11px] text-amber-200"
                        >
                          Restart
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}

            {server.protected_services.map((svc) => (
              <div
                key={svc}
                className="flex items-center justify-between rounded-lg border border-white/[0.05] bg-[#090c12]/60 px-3.5 py-2 text-xs text-slate-400"
              >
                <div>
                  <span className="font-mono">{svc}</span>
                  <span className="ml-2 rounded bg-rose-400/10 px-1.5 py-0.5 text-[10px] text-rose-200">
                    protected
                  </span>
                </div>
                <span>{latest?.services_status?.[svc] ?? 'unknown'}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-5">
          <h3 className="text-sm font-semibold text-white">Top Processes</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.07] text-slate-400">
                <tr>
                  <th className="pb-2">PID</th>
                  <th className="pb-2">Command</th>
                  <th className="pb-2 text-right">CPU %</th>
                  <th className="pb-2 text-right">MEM %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {(latest?.top_processes ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-slate-500">
                      No process snapshot collected yet.
                    </td>
                  </tr>
                ) : (
                  latest!.top_processes.map((p) => (
                    <tr key={p.pid}>
                      <td className="py-2 font-mono text-slate-400">{p.pid}</td>
                      <td className="py-2 font-mono text-slate-200">{p.command}</td>
                      <td className="py-2 text-right font-mono text-cyan-200">{p.cpu_pct}</td>
                      <td className="py-2 text-right font-mono text-emerald-200">{p.mem_pct}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
