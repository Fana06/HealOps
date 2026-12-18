import type {
  ActivityLog,
  AIAnalysis,
  DashboardSummary,
  Incident,
  NotificationChannel,
  RecoveryExecution,
  RecoveryPolicy,
  Server,
  ServerFormInput,
  ServerMetric,
  ServerMonitoringOverview,
  SSHTestResult,
  TokenResponse,
  User,
  UserRole,
} from '../types'
import { apiRequest } from './apiClient'

export const authApi = {
  setupStatus: () => apiRequest<{ has_users: boolean }>('/api/auth/setup-status'),
  register: (payload: { username: string; email: string; password: string; full_name?: string }) =>
    apiRequest<TokenResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (username: string, password: string) =>
    apiRequest<TokenResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => apiRequest<{ message: string }>('/api/auth/logout', { method: 'POST' }),
  me: () => apiRequest<User>('/api/auth/me'),
  listUsers: () => apiRequest<User[]>('/api/users'),
  createUser: (payload: {
    username: string
    email: string
    password: string
    full_name: string
    role: UserRole
  }) =>
    apiRequest<User>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteUser: (id: number) => apiRequest<void>(`/api/users/${id}`, { method: 'DELETE' }),
}

export const dashboardApi = {
  summary: (signal?: AbortSignal) => apiRequest<DashboardSummary>('/api/dashboard/summary', { signal }),
  activities: (limit = 50) => apiRequest<ActivityLog[]>(`/api/activities?limit=${limit}`),
}

export const serversApi = {
  list: (params?: { search?: string; environment?: string; status?: string }) => {
    const qs = new URLSearchParams()
    if (params?.search) qs.set('search', params.search)
    if (params?.environment) qs.set('environment', params.environment)
    if (params?.status) qs.set('status', params.status)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return apiRequest<Server[]>(`/api/servers${suffix}`)
  },
  get: (id: number) => apiRequest<Server>(`/api/servers/${id}`),
  create: (payload: ServerFormInput) =>
    apiRequest<Server>('/api/servers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: number, payload: Partial<ServerFormInput>) =>
    apiRequest<Server>(`/api/servers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  remove: (id: number) => apiRequest<void>(`/api/servers/${id}`, { method: 'DELETE' }),
  testSsh: (id: number) => apiRequest<SSHTestResult>(`/api/servers/${id}/test-ssh`, { method: 'POST' }),
  collectNow: (id: number) => apiRequest<ServerMetric>(`/api/servers/${id}/collect`, { method: 'POST' }),
}

export const monitoringApi = {
  overview: () => apiRequest<ServerMonitoringOverview[]>('/api/monitoring/overview'),
  metrics: (serverId: number, range: '1h' | '6h' | '24h' | '7d' = '1h') =>
    apiRequest<ServerMetric[]>(`/api/servers/${serverId}/metrics?range=${range}`),
}

export const incidentsApi = {
  list: (params?: { status?: string; severity?: string }) => {
    const qs = new URLSearchParams()
    if (params?.status) qs.set('status', params.status)
    if (params?.severity) qs.set('severity', params.severity)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return apiRequest<Incident[]>(`/api/incidents${suffix}`)
  },
  acknowledge: (id: number) =>
    apiRequest<Incident>(`/api/incidents/${id}/acknowledge`, { method: 'POST' }),
  resolve: (id: number, resolution_note: string) =>
    apiRequest<Incident>(`/api/incidents/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolution_note }),
    }),
  listChannels: () => apiRequest<NotificationChannel[]>('/api/alerts/channels'),
  createChannel: (payload: {
    name: string
    channel_type: 'webhook' | 'log'
    target_url: string
    min_severity: 'critical' | 'high' | 'medium' | 'low'
  }) =>
    apiRequest<NotificationChannel>('/api/alerts/channels', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteChannel: (id: number) =>
    apiRequest<void>(`/api/alerts/channels/${id}`, { method: 'DELETE' }),
}

export const recoveryApi = {
  listPolicies: () => apiRequest<RecoveryPolicy[]>('/api/recovery/policies'),
  createPolicy: (payload: {
    name: string
    description: string
    server_id: number | null
    trigger_category: string
    action_type: string
    target_service: string
    requires_approval: boolean
    max_retries: number
    cooldown_seconds: number
  }) =>
    apiRequest<RecoveryPolicy>('/api/recovery/policies', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  togglePolicy: (id: number, is_enabled: boolean) =>
    apiRequest<RecoveryPolicy>(`/api/recovery/policies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_enabled }),
    }),
  listExecutions: () => apiRequest<RecoveryExecution[]>('/api/recovery/executions'),
  trigger: (payload: {
    server_id: number
    incident_id?: number | null
    action_type: string
    target_service: string
    require_approval?: boolean
  }) =>
    apiRequest<RecoveryExecution>('/api/recovery/trigger', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  approve: (id: number) =>
    apiRequest<RecoveryExecution>(`/api/recovery/executions/${id}/approve`, { method: 'POST' }),
  reject: (id: number) =>
    apiRequest<RecoveryExecution>(`/api/recovery/executions/${id}/reject`, { method: 'POST' }),
}

export const aiApi = {
  listAnalyses: () => apiRequest<AIAnalysis[]>('/api/ai/analyses'),
  analyzeIncident: (incidentId: number) =>
    apiRequest<AIAnalysis>(`/api/ai/analyze-incident/${incidentId}`, { method: 'POST' }),
  analyzeLogs: (payload: { server_id?: number | null; logs: string; question: string }) =>
    apiRequest<AIAnalysis>('/api/ai/analyze-logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  ask: (payload: { server_id?: number | null; incident_id?: number | null; question: string }) =>
    apiRequest<AIAnalysis>('/api/ai/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
}
