import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { aiApi, incidentsApi } from '../services/healopsApi'
import type { AIAnalysis, Incident } from '../types'

type IncidentsPageProps = {
  refreshSignal: number
}

export function IncidentsPage({ refreshSignal }: IncidentsPageProps) {
  const { user } = useAuth()
  const canOperate = user?.role === 'admin' || user?.role === 'operator'

  const [incidents, setIncidents] = useState<Incident[]>([])
  const [statusFilter, setStatusFilter] = useState('')
  const [severityFilter, setSeverityFilter] = useState('')
  const [diagnosis, setDiagnosis] = useState<AIAnalysis | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await incidentsApi.list({
        status: statusFilter || undefined,
        severity: severityFilter || undefined,
      })
      setIncidents(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load incidents')
    }
  }, [severityFilter, statusFilter])

  useEffect(() => {
    void load()
  }, [load, refreshSignal])

  const handleAck = async (id: number) => {
    await incidentsApi.acknowledge(id)
    await load()
  }

  const handleResolve = async (id: number) => {
    const note = window.prompt('Resolution note:', 'Resolved by operator') ?? 'Resolved by operator'
    await incidentsApi.resolve(id, note)
    await load()
  }

  const handleDiagnose = async (id: number) => {
    setError(null)
    try {
      setDiagnosis(await aiApi.analyzeIncident(id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI diagnosis failed')
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white">Incidents & Alerts</h2>
        <p className="mt-1 text-sm text-slate-400">
          Deduplicated infrastructure incidents with severity classification and lifecycle tracking.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-xs text-rose-100">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-white/[0.08] bg-[#0e131c] px-3 py-2 text-xs text-slate-200"
        >
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="recovering">Recovering</option>
          <option value="resolved">Resolved</option>
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-lg border border-white/[0.08] bg-[#0e131c] px-3 py-2 text-xs text-slate-200"
        >
          <option value="">All severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {diagnosis && (
        <div className="rounded-xl border border-cyan-400/30 bg-cyan-400/[0.07] p-5 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-cyan-200">
              AI Diagnosis ({diagnosis.provider} / {diagnosis.model})
            </p>
            <button
              type="button"
              onClick={() => setDiagnosis(null)}
              className="text-slate-400 hover:text-white"
            >
              Dismiss
            </button>
          </div>
          <p className="text-white">{diagnosis.diagnosis}</p>
          <p className="text-slate-300">
            <span className="font-medium text-slate-200">Root Cause:</span> {diagnosis.root_cause}
          </p>
          {diagnosis.recommended_actions.length > 0 && (
            <div>
              <p className="font-medium text-slate-200">Recommended Actions:</p>
              <ul className="mt-1 list-disc pl-5 text-slate-300">
                {diagnosis.recommended_actions.map((a, idx) => (
                  <li key={idx}>
                    <span className="font-mono text-cyan-200">{a.action_type}</span>
                    {a.target_service ? ` (${a.target_service})` : ''}: {a.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="space-y-3">
        {incidents.length === 0 ? (
          <div className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-6 text-center text-xs text-slate-500">
            No incidents found.
          </div>
        ) : (
          incidents.map((inc) => (
            <div
              key={inc.id}
              className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-[#0e131c] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      inc.severity === 'critical'
                        ? 'bg-rose-400/20 text-rose-200'
                        : inc.severity === 'high'
                          ? 'bg-amber-400/20 text-amber-200'
                          : 'bg-sky-400/20 text-sky-200'
                    }`}
                  >
                    {inc.severity}
                  </span>
                  <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[10px] uppercase text-slate-300">
                    {inc.status}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Occurrences: {inc.occurrence_count}
                  </span>
                </div>
                <p className="text-sm font-medium text-white">{inc.title}</p>
                <p className="text-xs text-slate-400">{inc.description}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleDiagnose(inc.id)}
                  className="rounded border border-cyan-400/30 px-3 py-1.5 text-xs text-cyan-200 hover:bg-cyan-400/10"
                >
                  AI Diagnose
                </button>
                {canOperate && inc.status === 'open' && (
                  <button
                    type="button"
                    onClick={() => void handleAck(inc.id)}
                    className="rounded border border-white/[0.1] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
                  >
                    Acknowledge
                  </button>
                )}
                {canOperate && inc.status !== 'resolved' && (
                  <button
                    type="button"
                    onClick={() => void handleResolve(inc.id)}
                    className="rounded border border-emerald-400/30 px-3 py-1.5 text-xs text-emerald-200 hover:bg-emerald-400/10"
                  >
                    Resolve
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
