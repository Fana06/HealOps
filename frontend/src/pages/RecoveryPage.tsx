import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { recoveryApi } from '../services/healopsApi'
import type { RecoveryExecution, RecoveryPolicy } from '../types'

export function RecoveryPage() {
  const { user } = useAuth()
  const canOperate = user?.role === 'admin' || user?.role === 'operator'

  const [policies, setPolicies] = useState<RecoveryPolicy[]>([])
  const [executions, setExecutions] = useState<RecoveryExecution[]>([])
  const [error, setError] = useState<string | null>(null)
  const [showPolicyForm, setShowPolicyForm] = useState(false)

  const [name, setName] = useState('')
  const [triggerCategory, setTriggerCategory] = useState('service')
  const [actionType, setActionType] = useState('restart_service')
  const [targetService, setTargetService] = useState('')
  const [requiresApproval, setRequiresApproval] = useState(true)

  const load = useCallback(async () => {
    try {
      const [pol, execs] = await Promise.all([
        recoveryApi.listPolicies(),
        recoveryApi.listExecutions(),
      ])
      setPolicies(pol)
      setExecutions(execs)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load recovery data')
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const handleCreatePolicy = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await recoveryApi.createPolicy({
        name,
        description: `Auto-${actionType} on ${triggerCategory}`,
        server_id: null,
        trigger_category: triggerCategory,
        action_type: actionType,
        target_service: targetService,
        requires_approval: requiresApproval,
        max_retries: 2,
        cooldown_seconds: 300,
      })
      setShowPolicyForm(false)
      setName('')
      setTargetService('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create policy')
    }
  }

  const handleApprove = async (id: number) => {
    setError(null)
    try {
      await recoveryApi.approve(id)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed')
    }
  }

  const handleReject = async (id: number) => {
    setError(null)
    try {
      await recoveryApi.reject(id)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed')
    }
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">Self-Healing & Recovery Engine</h2>
          <p className="mt-1 text-sm text-slate-400">
            Allowlisted recovery policies, human-in-the-loop approvals, and verified execution history.
          </p>
        </div>
        {canOperate && (
          <button
            type="button"
            onClick={() => setShowPolicyForm((v) => !v)}
            className="rounded-lg bg-cyan-300 px-4 py-2 text-xs font-semibold text-slate-950"
          >
            {showPolicyForm ? 'Cancel' : '+ New Policy'}
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-xs text-rose-100">
          {error}
        </div>
      )}

      {showPolicyForm && (
        <form
          onSubmit={(e) => void handleCreatePolicy(e)}
          className="grid gap-3 rounded-xl border border-white/[0.08] bg-[#0e131c] p-5 sm:grid-cols-2"
        >
          <input
            required
            placeholder="Policy name (e.g. Restart Nginx)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
          />
          <select
            value={triggerCategory}
            onChange={(e) => setTriggerCategory(e.target.value)}
            className="rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
          >
            <option value="service">Trigger: Service Down</option>
            <option value="cpu">Trigger: High CPU</option>
            <option value="memory">Trigger: High Memory</option>
            <option value="disk">Trigger: High Disk</option>
          </select>
          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value)}
            className="rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
          >
            <option value="restart_service">Action: Restart Managed Service</option>
            <option value="reload_service">Action: Reload Managed Service</option>
            <option value="fetch_logs">Action: Fetch Service Logs</option>
            <option value="collect_diagnostics">Action: Collect Diagnostics</option>
            <option value="clear_tmp">Action: Clear Stale /tmp</option>
          </select>
          <input
            placeholder="Target service (optional, e.g. nginx)"
            value={targetService}
            onChange={(e) => setTargetService(e.target.value)}
            className="rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
          />
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={requiresApproval}
              onChange={(e) => setRequiresApproval(e.target.checked)}
            />
            Require operator approval before execution
          </label>
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-lg bg-cyan-300 px-4 py-2 text-xs font-semibold text-slate-950"
            >
              Create Policy
            </button>
          </div>
        </form>
      )}

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-white">Recovery Policies</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {policies.length === 0 ? (
            <p className="text-xs text-slate-500">No recovery policies configured yet.</p>
          ) : (
            policies.map((pol) => (
              <div
                key={pol.id}
                className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0e131c] p-4 text-xs"
              >
                <div>
                  <p className="font-medium text-white">{pol.name}</p>
                  <p className="mt-1 text-slate-400">
                    On <span className="text-cyan-200">{pol.trigger_category}</span> →{' '}
                    <span className="font-mono">{pol.action_type}</span>
                    {pol.target_service ? ` (${pol.target_service})` : ''}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {pol.requires_approval ? 'Approval required' : 'Auto-execute'} · Max retries:{' '}
                    {pol.max_retries}
                  </p>
                </div>
                {canOperate && (
                  <button
                    type="button"
                    onClick={() => void recoveryApi.togglePolicy(pol.id, !pol.is_enabled).then(load)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                      pol.is_enabled
                        ? 'bg-emerald-400/15 text-emerald-300'
                        : 'bg-slate-400/15 text-slate-400'
                    }`}
                  >
                    {pol.is_enabled ? 'Enabled' : 'Disabled'}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-white">Execution & Approval Queue</h3>
        <div className="space-y-3">
          {executions.length === 0 ? (
            <p className="text-xs text-slate-500">No recovery executions yet.</p>
          ) : (
            executions.map((ex) => (
              <div
                key={ex.id}
                className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-4 text-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-white">
                      #{ex.id} · {ex.action_type}
                    </span>
                    {ex.target_service && (
                      <span className="rounded bg-white/[0.06] px-2 py-0.5 font-mono text-cyan-200">
                        {ex.target_service}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] ${
                        ex.status === 'succeeded'
                          ? 'bg-emerald-400/15 text-emerald-300'
                          : ex.status === 'pending_approval'
                            ? 'bg-amber-400/15 text-amber-300'
                            : ex.status === 'failed' || ex.status === 'rejected'
                              ? 'bg-rose-400/15 text-rose-300'
                              : 'bg-sky-400/15 text-sky-300'
                      }`}
                    >
                      {ex.status}
                    </span>
                  </div>

                  {canOperate && ex.status === 'pending_approval' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleApprove(ex.id)}
                        className="rounded bg-emerald-400/20 px-3 py-1 font-medium text-emerald-200 hover:bg-emerald-400/30"
                      >
                        Approve & Execute
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleReject(ex.id)}
                        className="rounded bg-rose-400/20 px-3 py-1 font-medium text-rose-200 hover:bg-rose-400/30"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>

                {ex.verification_output && (
                  <p className="text-[11px] text-emerald-300">
                    Verification: <span className="font-mono">{ex.verification_output}</span>
                  </p>
                )}
                {ex.error_message && (
                  <p className="text-[11px] text-rose-300">Error: {ex.error_message}</p>
                )}
                {ex.execution_output && (
                  <pre className="max-h-32 overflow-auto rounded-lg bg-[#090c12] p-2.5 font-mono text-[11px] text-slate-300">
                    {ex.execution_output}
                  </pre>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  )
}
