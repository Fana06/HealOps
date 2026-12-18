import { useState, type FormEvent } from 'react'
import { useAuth } from '../context/AuthContext'

export function LoginPage() {
  const { hasUsers, login, registerBootstrap } = useAuth()
  const isBootstrap = hasUsers === false

  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      if (isBootstrap) {
        await registerBootstrap({ username, email, password, full_name: fullName })
      } else {
        await login(username, password)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-[#090c12] px-4 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#0e131c] p-7 shadow-2xl">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-cyan-300 text-slate-950">
            <svg aria-hidden="true" className="size-5" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 3v18M3 12h18M5.64 5.64l12.72 12.72m0-12.72L5.64 18.36"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.8"
              />
              <circle cx="12" cy="12" r="3" fill="currentColor" />
            </svg>
          </span>
          <div>
            <h1 className="text-lg font-semibold text-white">HealOps Control Plane</h1>
            <p className="text-xs text-slate-400">
              {isBootstrap
                ? 'Initial setup: create your administrator account'
                : 'Sign in to manage infrastructure & self-healing'}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-rose-400/25 bg-rose-400/10 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
            />
          </div>

          {isBootstrap && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@company.com"
                  className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">Full name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Infrastructure Admin"
                  className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300">Password</label>
            <input
              type="password"
              required
              minLength={isBootstrap ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#090c12] px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-300"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-cyan-300 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 disabled:opacity-60"
          >
            {submitting
              ? 'Authenticating…'
              : isBootstrap
                ? 'Create Admin Account'
                : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
