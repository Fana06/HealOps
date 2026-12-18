import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { serversApi } from '../services/healopsApi'
import type { EnvironmentType, Server, ServerFormInput } from '../types'

type ServersPageProps = {
  onSelectServer: (serverId: number) => void
}

const emptyForm: ServerFormInput = {
  name: '',
  hostname: '',
  ip_address: '',
  ssh_port: 22,
  ssh_username: 'root',
  auth_type: 'password',
  credential: '',
  environment: 'production',
  description: '',
  managed_services: ['nginx'],
  protected_services: ['sshd', 'ssh', 'postgresql', 'systemd-journald'],
  monitoring_enabled: true,
  cpu_threshold: 85,
  memory_threshold: 85,
  disk_threshold: 90,
}

export function ServersPage({ onSelectServer }: ServersPageProps) {
  const { user } = useAuth()
  const canEdit = user?.role === 'admin' || user?.role === 'operator'

  const [servers, setServers] = useState<Server[]>([])
  const [search, setSearch] = useState('')
  const [envFilter, setEnvFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [banner, setBanner] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState<ServerFormInput>(emptyForm)
  const [managedInput, setManagedInput] = useState('nginx')
  const [protectedInput, setProtectedInput] = useState('sshd, ssh, postgresql, systemd-journald')

  const loadServers = useCallback(async () => {
    setLoading(true)
    try {
      const data = await serversApi.list({
        search: search || undefined,
        environment: envFilter || undefined,
        status: statusFilter || undefined,
      })
      setServers(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load servers')
    } finally {
      setLoading(false)
    }
  }, [envFilter, search, statusFilter])

  useEffect(() => {
    void loadServers()
  }, [loadServers])

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await serversApi.create({
        ...form,
        managed_services: managedInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        protected_services: protectedInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      })
      setShowModal(false)
      setForm(emptyForm)
      setBanner('Server added to inventory.')
      await loadServers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create server')
    }
  }

  const handleTestSsh = async (srv: Server) => {
    setBanner(null)
    setError(null)
    try {
      const res = await serversApi.testSsh(srv.id)
      setBanner(
        res.reachable
          ? `SSH to ${srv.name} succeeded (${res.latency_ms ?? 0}ms)`
          : `SSH to ${srv.name} failed: ${res.message}`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SSH test failed')
    }
  }

  const handleCollect = async (srv: Server) => {
    setBanner(null)
    setError(null)
    try {
      await serversApi.collectNow(srv.id)
      setBanner(`Collected live metrics from ${srv.name}.`)
      await loadServers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Metric collection failed')
      await loadServers()
    }
  }

  const handleDelete = async (srv: Server) => {
    if (!window.confirm(`Delete server '${srv.name}'?`)) return
    try {
      await serversApi.remove(srv.id)
      setBanner(`Deleted ${srv.name}.`)
      await loadServers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-white">Server Inventory</h2>
          <p className="mt-1 text-sm text-slate-400">
            Manage Linux hosts, encrypted SSH credentials, thresholds, and service allowlists.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="rounded-lg bg-cyan-300 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-200"
          >
            + Add Server
          </button>
        )}
      </div>

      {banner && (
        <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/10 px-4 py-3 text-xs text-cyan-100">
          {banner}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-xs text-rose-100">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          placeholder="Search name, hostname, IP…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-xs rounded-lg border border-white/[0.08] bg-[#0e131c] px-3.5 py-2 text-xs text-white outline-none focus:border-cyan-300"
        />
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
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-white/[0.08] bg-[#0e131c] px-3 py-2 text-xs text-slate-200"
        >
          <option value="">All statuses</option>
          <option value="online">Online</option>
          <option value="degraded">Degraded</option>
          <option value="offline">Offline</option>
          <option value="unknown">Unknown</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/[0.07] bg-[#0e131c]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/[0.07] text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Server</th>
              <th className="px-4 py-3 font-medium">Endpoint</th>
              <th className="px-4 py-3 font-medium">Environment</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">OS</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  Loading servers…
                </td>
              </tr>
            ) : servers.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  No servers match the current filter.
                </td>
              </tr>
            ) : (
              servers.map((srv) => (
                <tr key={srv.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onSelectServer(srv.id)}
                      className="font-medium text-cyan-200 hover:underline"
                    >
                      {srv.name}
                    </button>
                    <p className="text-[11px] text-slate-500">{srv.hostname}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300">
                    {srv.ssh_username}@{srv.ip_address}:{srv.ssh_port}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11px] capitalize text-slate-300">
                      {srv.environment}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                        srv.status === 'online'
                          ? 'bg-emerald-400/15 text-emerald-300'
                          : srv.status === 'degraded'
                            ? 'bg-amber-400/15 text-amber-300'
                            : srv.status === 'offline'
                              ? 'bg-rose-400/15 text-rose-300'
                              : 'bg-slate-400/15 text-slate-300'
                      }`}
                    >
                      {srv.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-400">
                    {srv.os_name ? `${srv.os_name} ${srv.os_version}` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectServer(srv.id)}
                        className="rounded border border-white/[0.1] px-2.5 py-1 text-slate-200 hover:bg-white/[0.06]"
                      >
                        Details
                      </button>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleTestSsh(srv)}
                            className="rounded border border-white/[0.1] px-2.5 py-1 text-slate-200 hover:bg-white/[0.06]"
                          >
                            Test SSH
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCollect(srv)}
                            className="rounded border border-cyan-400/30 px-2.5 py-1 text-cyan-200 hover:bg-cyan-400/10"
                          >
                            Collect
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(srv)}
                            className="rounded border border-rose-400/30 px-2.5 py-1 text-rose-200 hover:bg-rose-400/10"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#0e131c] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Add Linux Server</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs text-slate-300">Server Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="prod-web-01"
                  className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300">Hostname</label>
                <input
                  required
                  value={form.hostname}
                  onChange={(e) => setForm({ ...form, hostname: e.target.value })}
                  placeholder="prod-web-01.internal"
                  className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300">IP Address</label>
                <input
                  required
                  value={form.ip_address}
                  onChange={(e) => setForm({ ...form, ip_address: e.target.value })}
                  placeholder="192.168.1.50"
                  className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300">Environment</label>
                <select
                  value={form.environment}
                  onChange={(e) =>
                    setForm({ ...form, environment: e.target.value as EnvironmentType })
                  }
                  className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
                >
                  <option value="production">Production</option>
                  <option value="staging">Staging</option>
                  <option value="development">Development</option>
                  <option value="testing">Testing</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-300">SSH Username</label>
                <input
                  required
                  value={form.ssh_username}
                  onChange={(e) => setForm({ ...form, ssh_username: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300">SSH Port</label>
                <input
                  type="number"
                  required
                  value={form.ssh_port}
                  onChange={(e) => setForm({ ...form, ssh_port: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-300">Auth Type</label>
              <select
                value={form.auth_type}
                onChange={(e) =>
                  setForm({ ...form, auth_type: e.target.value as 'password' | 'private_key' })
                }
                className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
              >
                <option value="password">Password</option>
                <option value="private_key">SSH Private Key</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-300">
                {form.auth_type === 'private_key' ? 'SSH Private Key (encrypted at rest)' : 'SSH Password (encrypted at rest)'}
              </label>
              <textarea
                rows={form.auth_type === 'private_key' ? 4 : 2}
                value={form.credential}
                onChange={(e) => setForm({ ...form, credential: e.target.value })}
                className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 font-mono text-xs text-white"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs text-slate-300">Managed Services (comma-separated)</label>
                <input
                  value={managedInput}
                  onChange={(e) => setManagedInput(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-300">Protected Services (comma-separated)</label>
                <input
                  value={protectedInput}
                  onChange={(e) => setProtectedInput(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-white/[0.1] px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-cyan-300 px-4 py-2 text-xs font-semibold text-slate-950"
              >
                Save Server
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
