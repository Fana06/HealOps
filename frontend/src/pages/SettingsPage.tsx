import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'
import { authApi, incidentsApi } from '../services/healopsApi'
import type { NotificationChannel, User, UserRole } from '../types'

export function SettingsPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'admin'

  const [users, setUsers] = useState<User[]>([])
  const [channels, setChannels] = useState<NotificationChannel[]>([])
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('operator')

  const [chName, setChName] = useState('')
  const [chUrl, setChUrl] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    try {
      const ch = await incidentsApi.listChannels()
      setChannels(ch)
      if (isAdmin) {
        setUsers(await authApi.listUsers())
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings')
    }
  }

  useEffect(() => {
    void load()
  }, [isAdmin])

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await authApi.createUser({ username, email, password, full_name: username, role })
      setUsername('')
      setEmail('')
      setPassword('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user')
    }
  }

  const handleCreateChannel = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await incidentsApi.createChannel({
        name: chName,
        channel_type: 'webhook',
        target_url: chUrl,
        min_severity: 'high',
      })
      setChName('')
      setChUrl('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create channel')
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-semibold text-white">Settings & Administration</h2>
        <p className="mt-1 text-sm text-slate-400">
          Manage user access control (RBAC) and incident notification channels.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-xs text-rose-100">
          {error}
        </div>
      )}

      {isAdmin && (
        <section className="space-y-4 rounded-xl border border-white/[0.07] bg-[#0e131c] p-5">
          <h3 className="text-sm font-semibold text-white">User Management</h3>
          <form onSubmit={(e) => void handleCreateUser(e)} className="grid gap-3 sm:grid-cols-5">
            <input
              required
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
            />
            <input
              required
              type="password"
              minLength={8}
              placeholder="Password (min 8)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
            >
              <option value="operator">Operator</option>
              <option value="viewer">Viewer</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-cyan-300 px-3 py-2 text-xs font-semibold text-slate-950"
            >
              Add User
            </button>
          </form>

          <div className="divide-y divide-white/[0.05] text-xs">
            {users.map((u) => (
              <div key={u.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-medium text-white">{u.username}</span>{' '}
                  <span className="text-slate-400">({u.email})</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded bg-white/[0.06] px-2 py-0.5 uppercase text-cyan-200">
                    {u.role}
                  </span>
                  {u.id !== user?.id && (
                    <button
                      type="button"
                      onClick={() => void authApi.deleteUser(u.id).then(load)}
                      className="text-rose-300 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4 rounded-xl border border-white/[0.07] bg-[#0e131c] p-5">
        <h3 className="text-sm font-semibold text-white">Alert Notification Channels</h3>
        {isAdmin && (
          <form onSubmit={(e) => void handleCreateChannel(e)} className="grid gap-3 sm:grid-cols-3">
            <input
              required
              placeholder="Channel name (e.g. Ops Slack Webhook)"
              value={chName}
              onChange={(e) => setChName(e.target.value)}
              className="rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
            />
            <input
              required
              placeholder="https://hooks.example.com/..."
              value={chUrl}
              onChange={(e) => setChUrl(e.target.value)}
              className="rounded-lg border border-white/[0.1] bg-[#090c12] px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="rounded-lg bg-cyan-300 px-3 py-2 text-xs font-semibold text-slate-950"
            >
              Add Webhook
            </button>
          </form>
        )}

        <div className="divide-y divide-white/[0.05] text-xs">
          {channels.length === 0 ? (
            <p className="text-slate-500">No notification channels configured.</p>
          ) : (
            channels.map((ch) => (
              <div key={ch.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-medium text-white">{ch.name}</span>{' '}
                  <span className="font-mono text-slate-400">{ch.target_url}</span>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void incidentsApi.deleteChannel(ch.id).then(load)}
                    className="text-rose-300 hover:underline"
                  >
                    Delete
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  )
}
