import { useEffect, useState } from 'react'
import { Sidebar, type NavPage } from './components/Sidebar'
import { useAuth } from './context/AuthContext'
import { AIPage } from './pages/AIPage'
import { IncidentsPage } from './pages/IncidentsPage'
import { LoginPage } from './pages/LoginPage'
import { MonitoringPage } from './pages/MonitoringPage'
import { OverviewPage } from './pages/OverviewPage'
import { RecoveryPage } from './pages/RecoveryPage'
import { ServerDetailPage } from './pages/ServerDetailPage'
import { ServersPage } from './pages/ServersPage'
import { SettingsPage } from './pages/SettingsPage'
import { getWebSocketUrl } from './services/apiClient'
import { dashboardApi } from './services/healopsApi'

const pageTitles: Record<NavPage, string> = {
  overview: 'Infrastructure Overview',
  servers: 'Server Inventory',
  monitoring: 'Fleet Observability',
  incidents: 'Incidents & Alerts',
  recovery: 'Self-Healing & Recovery',
  ai: 'AI Infrastructure Intelligence',
  settings: 'Settings & Administration',
}

function App() {
  const { user, loading, logout } = useAuth()
  const [activePage, setActivePage] = useState<NavPage>('overview')
  const [selectedServerId, setSelectedServerId] = useState<number | null>(null)
  const [refreshSignal, setRefreshSignal] = useState(0)
  const [openIncidentsCount, setOpenIncidentsCount] = useState(0)
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0)
  const [wsConnected, setWsConnected] = useState(false)

  useEffect(() => {
    if (!user) return

    const loadBadges = async () => {
      try {
        const s = await dashboardApi.summary()
        setOpenIncidentsCount(s.open_incidents)
        setPendingApprovalsCount(s.pending_approvals)
      } catch {
        // Ignore transient errors
      }
    }
    void loadBadges()

    let ws: WebSocket | null = null
    let closed = false
    try {
      ws = new WebSocket(getWebSocketUrl())
      ws.onopen = () => {
        if (!closed) setWsConnected(true)
      }
      ws.onclose = () => {
        if (!closed) setWsConnected(false)
      }
      ws.onmessage = () => {
        setRefreshSignal((v) => v + 1)
        void loadBadges()
      }
    } catch {
      setWsConnected(false)
    }

    return () => {
      closed = true
      ws?.close()
    }
  }, [user])

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#090c12] text-sm text-slate-400">
        Loading HealOps control plane…
      </div>
    )
  }

  if (!user) {
    return <LoginPage />
  }

  const handleSelectPage = (page: NavPage) => {
    setActivePage(page)
    setSelectedServerId(null)
  }

  const handleSelectServer = (serverId: number) => {
    setSelectedServerId(serverId)
    setActivePage('servers')
  }

  return (
    <div className="min-h-screen bg-[#090c12] text-slate-100">
      <div className="flex min-h-screen flex-col lg:flex-row">
        <Sidebar
          activePage={activePage}
          onSelectPage={handleSelectPage}
          user={user}
          onLogout={() => void logout()}
          openIncidentsCount={openIncidentsCount}
          pendingApprovalsCount={pendingApprovalsCount}
        />

        <main className="min-w-0 flex-1">
          <header className="flex flex-col gap-3 border-b border-white/[0.06] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
            <div>
              <p className="text-xs font-medium tracking-[0.18em] text-slate-500 uppercase">
                HealOps / {pageTitles[activePage]}
              </p>
              <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-white sm:text-2xl">
                {pageTitles[activePage]}
              </h1>
            </div>
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-slate-200">
              <span
                className={`size-2 rounded-full ${
                  wsConnected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {wsConnected ? 'Live Stream Connected' : 'Polling Ready'}
            </div>
          </header>

          <div className="mx-auto max-w-7xl px-5 py-7 sm:px-8 lg:px-10">
            {activePage === 'overview' && (
              <OverviewPage
                refreshSignal={refreshSignal}
                onNavigate={(p) => handleSelectPage(p)}
              />
            )}
            {activePage === 'servers' && selectedServerId !== null && (
              <ServerDetailPage
                serverId={selectedServerId}
                onBack={() => setSelectedServerId(null)}
              />
            )}
            {activePage === 'servers' && selectedServerId === null && (
              <ServersPage onSelectServer={handleSelectServer} />
            )}
            {activePage === 'monitoring' && (
              <MonitoringPage
                refreshSignal={refreshSignal}
                onSelectServer={handleSelectServer}
              />
            )}
            {activePage === 'incidents' && <IncidentsPage refreshSignal={refreshSignal} />}
            {activePage === 'recovery' && <RecoveryPage />}
            {activePage === 'ai' && <AIPage />}
            {activePage === 'settings' && <SettingsPage />}
          </div>
        </main>
      </div>
    </div>
  )
}

export default App
