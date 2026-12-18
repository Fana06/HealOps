import { useEffect, useState, type FormEvent } from 'react'
import { aiApi, serversApi } from '../services/healopsApi'
import type { AIAnalysis, Server } from '../types'

export function AIPage() {
  const [analyses, setAnalyses] = useState<AIAnalysis[]>([])
  const [servers, setServers] = useState<Server[]>([])
  const [selectedServerId, setSelectedServerId] = useState<string>('')
  const [question, setQuestion] = useState('')
  const [logs, setLogs] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    const [aList, sList] = await Promise.all([aiApi.listAnalyses(), serversApi.list()])
    setAnalyses(aList)
    setServers(sList)
  }

  useEffect(() => {
    void load()
  }, [])

  const handleAsk = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const serverId = selectedServerId ? Number(selectedServerId) : null
      if (logs.trim()) {
        await aiApi.analyzeLogs({ server_id: serverId, logs, question })
      } else {
        await aiApi.ask({ server_id: serverId, question })
      }
      setQuestion('')
      setLogs('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI analysis failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-white">AI Infrastructure Intelligence</h2>
        <p className="mt-1 text-sm text-slate-400">
          Context-aware root cause analysis, log diagnosis, and safe recovery recommendations.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-xs text-rose-100">
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => void handleAsk(e)}
        className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0e131c] p-5"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs text-slate-300">Server Context (optional)</label>
            <select
              value={selectedServerId}
              onChange={(e) => setSelectedServerId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
            >
              <option value="">Fleet-wide / General</option>
              {servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.ip_address})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-300">Question / Objective</label>
            <input
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Why is nginx failing or why did CPU spike?"
              className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-300">Log Excerpt (optional)</label>
          <textarea
            rows={4}
            value={logs}
            onChange={(e) => setLogs(e.target.value)}
            placeholder="Paste journalctl or /var/log excerpt here for log analysis…"
            className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 font-mono text-xs text-white"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-cyan-300 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-60"
          >
            {loading ? 'Analyzing…' : 'Run AI Analysis'}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {analyses.map((a) => (
          <div
            key={a.id}
            className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-5 text-xs space-y-2"
          >
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>
                {a.analysis_type} · {a.provider} ({a.model}) · confidence: {a.confidence}
              </span>
              <span>{new Date(a.created_at).toLocaleString()}</span>
            </div>
            <p className="font-semibold text-white">{a.diagnosis}</p>
            <p className="text-slate-300">{a.root_cause}</p>
            {a.recommended_actions.length > 0 && (
              <div className="pt-1">
                <p className="font-medium text-cyan-200">Recommended Actions (advisory):</p>
                <ul className="mt-1 list-disc pl-5 text-slate-300">
                  {a.recommended_actions.map((act, idx) => (
                    <li key={idx}>
                      <span className="font-mono text-white">{act.action_type}</span>
                      {act.target_service ? ` (${act.target_service})` : ''}: {act.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
