import { useCallback, useEffect, useState } from 'react'
import { Sidebar } from './components/Sidebar'
import { StatusCard } from './components/StatusCard'
import { checkHealth, HealthApiError } from './services/api'
import type { HealthResponse } from './types/health'

type RequestState = 'loading' | 'success' | 'error'

function App() {
  const [requestState, setRequestState] = useState<RequestState>('loading')
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [lastChecked, setLastChecked] = useState<Date | null>(null)

  const handleHealthSuccess = useCallback((result: HealthResponse) => {
    setHealth(result)
    setErrorMessage(null)
    setRequestState('success')
    setLastChecked(new Date())
  }, [])

  const handleHealthFailure = useCallback((error: unknown) => {
    if (error instanceof HealthApiError) {
      setHealth(error.healthResponse ?? null)
      setErrorMessage(error.message)
    } else {
      setHealth(null)
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred while checking the backend.',
      )
    }

    setRequestState('error')
    setLastChecked(new Date())
  }, [])

  const runHealthCheck = useCallback(async () => {
    setRequestState('loading')
    setErrorMessage(null)

    try {
      handleHealthSuccess(await checkHealth())
    } catch (error: unknown) {
      handleHealthFailure(error)
    }
  }, [handleHealthFailure, handleHealthSuccess])

  useEffect(() => {
    const controller = new AbortController()
    void checkHealth(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) handleHealthSuccess(result)
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) handleHealthFailure(error)
      })

    return () => controller.abort()
  }, [handleHealthFailure, handleHealthSuccess])

  const isChecking = requestState === 'loading'
  const backendValue =
    requestState === 'loading'
      ? 'Checking'
      : requestState === 'error'
        ? health
          ? 'Degraded'
          : 'Unavailable'
        : 'Online'
  const databaseValue =
    requestState === 'loading'
      ? 'Checking'
      : health
        ? health.database === 'available'
          ? 'Available'
          : 'Unavailable'
        : 'Unknown'
  const applicationValue =
    requestState === 'loading'
      ? 'Checking'
      : health
        ? health.status === 'healthy'
          ? 'Healthy'
          : 'Unhealthy'
        : 'Unknown'

  const backendTone =
    requestState === 'loading'
      ? 'pending'
      : requestState === 'success'
        ? 'healthy'
        : 'unhealthy'
  const databaseTone =
    requestState === 'loading'
      ? 'pending'
      : health?.database === 'available'
        ? 'healthy'
        : health?.database === 'unavailable'
          ? 'unhealthy'
          : 'unknown'
  const applicationTone =
    requestState === 'loading'
      ? 'pending'
      : health?.status === 'healthy'
        ? 'healthy'
        : health?.status === 'unhealthy'
          ? 'unhealthy'
          : 'unknown'

  const checkedAt = lastChecked
    ? new Intl.DateTimeFormat('en', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(lastChecked)
    : 'Not checked yet'

  return (
    <div className="min-h-screen bg-[#090c12] text-slate-100">
      <div className="flex min-h-screen flex-col lg:flex-row">
        <Sidebar />

        <main className="min-w-0 flex-1">
          <header className="flex flex-col gap-4 border-b border-white/[0.06] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
            <div>
              <p className="text-xs font-medium tracking-[0.18em] text-slate-500 uppercase">
                HealOps / Overview
              </p>
              <h1 className="mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">
                Infrastructure overview
              </h1>
            </div>
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-sky-400/15 bg-sky-400/[0.07] px-3 py-1.5 text-xs font-medium text-sky-200">
              <span className="size-1.5 rounded-full bg-sky-300" />
              Development
            </div>
          </header>

          <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
            <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Service health
                </h2>
                <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-400">
                  A live connection check for the HealOps API and its database.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void runHealthCheck()}
                disabled={isChecking}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-cyan-300 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200 disabled:cursor-not-allowed disabled:opacity-55"
              >
                <svg
                  aria-hidden="true"
                  className={`size-4 ${isChecking ? 'animate-spin' : ''}`}
                  viewBox="0 0 24 24"
                  fill="none"
                >
                  <path
                    d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4m-4 5a8 8 0 0 0 14.9 3M20 20v-4h-4"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                  />
                </svg>
                {isChecking ? 'Checking…' : 'Check connection'}
              </button>
            </section>

            {errorMessage && (
              <div
                className="mt-6 flex items-start gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3.5 text-sm text-rose-100"
                role="alert"
              >
                <svg
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-rose-300"
                  viewBox="0 0 24 24"
                  fill="none"
                >
                  <circle
                    cx="12"
                    cy="12"
                    r="9"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M12 8v4m0 4h.01"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeWidth="1.7"
                  />
                </svg>
                <div>
                  <p className="font-medium">Health check could not complete</p>
                  <p className="mt-1 text-rose-100/70">{errorMessage}</p>
                </div>
              </div>
            )}

            <section
              aria-label="Service status"
              className="mt-7 grid gap-4 md:grid-cols-3"
            >
              <StatusCard
                title="Backend API"
                value={backendValue}
                detail={
                  requestState === 'loading'
                    ? 'Requesting /api/health'
                    : requestState === 'success'
                      ? 'Health endpoint responding'
                      : health
                        ? 'Health endpoint reported an issue'
                        : 'Unable to reach health endpoint'
                }
                tone={backendTone}
                icon="api"
              />
              <StatusCard
                title="PostgreSQL"
                value={databaseValue}
                detail={
                  health
                    ? 'Reported by the backend health check'
                    : 'Database state is not known'
                }
                tone={databaseTone}
                icon="database"
              />
              <StatusCard
                title="HealOps application"
                value={applicationValue}
                detail="Summary from the backend health response"
                tone={applicationTone}
                icon="application"
              />
            </section>

            <section className="mt-7 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
              <div className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      Connection overview
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Status is based only on the configured health endpoint.
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                      requestState === 'success'
                        ? 'bg-emerald-400/10 text-emerald-300'
                        : requestState === 'error'
                          ? 'bg-rose-400/10 text-rose-300'
                          : 'bg-slate-400/10 text-slate-300'
                    }`}
                  >
                    {requestState === 'success'
                      ? 'CONNECTED'
                      : requestState === 'error'
                        ? 'ATTENTION'
                        : 'CHECKING'}
                  </span>
                </div>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3 rounded-lg border border-white/[0.06] bg-[#0a0e15] px-4 py-3">
                    <span
                      className={`size-2 shrink-0 rounded-full ${
                        requestState === 'success'
                          ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.6)]'
                          : requestState === 'error'
                            ? 'bg-rose-400'
                            : 'animate-pulse bg-slate-400'
                      }`}
                    />
                    <span className="truncate font-mono text-xs text-slate-300">
                      GET /api/health
                    </span>
                  </div>
                  <div className="hidden text-slate-600 sm:block" aria-hidden="true">
                    →
                  </div>
                  <div className="flex min-w-0 flex-1 items-center gap-3 rounded-lg border border-white/[0.06] bg-[#0a0e15] px-4 py-3">
                    <span
                      className={`size-2 shrink-0 rounded-full ${
                        databaseTone === 'healthy'
                          ? 'bg-emerald-400'
                          : databaseTone === 'unhealthy'
                            ? 'bg-rose-400'
                            : 'bg-slate-500'
                      }`}
                    />
                    <span className="truncate text-xs text-slate-300">
                      Database status from API
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-[#0e131c] p-5 sm:p-6">
                <p className="text-sm font-semibold text-white">
                  Last connection check
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Local time on this device
                </p>
                <p className="mt-6 font-mono text-xl font-medium tracking-tight text-slate-100">
                  {checkedAt}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Checks run on page load and when requested.
                </p>
              </div>
            </section>

            <footer className="mt-8 border-t border-white/[0.06] pt-5 text-xs leading-5 text-slate-500">
              Phase 1 displays API-reported health only. Monitoring, incident
              management, and recovery actions are not enabled.
            </footer>
          </div>
        </main>
      </div>
    </div>
  )
}

export default App
