export type UserRole = 'admin' | 'operator' | 'viewer'

export type User = {
  id: number
  username: string
  email: string
  full_name: string
  role: UserRole
  is_active: boolean
  last_login_at: string | null
  created_at: string
}

export type TokenResponse = {
  access_token: string
  token_type: string
  expires_in: number
  user: User
}

export type ServerStatus = 'online' | 'offline' | 'degraded' | 'unknown'
export type EnvironmentType = 'production' | 'staging' | 'development' | 'testing'
export type AuthType = 'password' | 'private_key'

export type Server = {
  id: number
  name: string
  hostname: string
  ip_address: string
  ssh_port: number
  ssh_username: string
  auth_type: AuthType
  has_credential: boolean
  environment: EnvironmentType
  status: ServerStatus
  os_name: string
  os_version: string
  architecture: string
  cpu_cores: number | null
  memory_total_mb: number | null
  disk_total_gb: number | null
  description: string
  tags: string[]
  managed_services: string[]
  protected_services: string[]
  server_metadata: Record<string, unknown>
  monitoring_enabled: boolean
  monitoring_interval_sec: number
  cpu_threshold: number
  memory_threshold: number
  disk_threshold: number
  last_seen_at: string | null
  last_error: string
  created_at: string
  updated_at: string
}

export type ServerFormInput = {
  name: string
  hostname: string
  ip_address: string
  ssh_port: number
  ssh_username: string
  auth_type: AuthType
  credential: string
  environment: EnvironmentType
  description: string
  managed_services: string[]
  protected_services: string[]
  monitoring_enabled: boolean
  cpu_threshold: number
  memory_threshold: number
  disk_threshold: number
}

export type SSHTestResult = {
  server_id: number
  reachable: boolean
  latency_ms: number | null
  os_info: Record<string, unknown>
  message: string
}

export type ServerMetric = {
  id: number
  server_id: number
  cpu_usage_pct: number
  load_1m: number
  load_5m: number
  load_15m: number
  memory_used_mb: number
  memory_total_mb: number
  memory_usage_pct: number
  disk_used_gb: number
  disk_total_gb: number
  disk_usage_pct: number
  uptime_seconds: number
  network_rx_bytes: number
  network_tx_bytes: number
  network_interfaces: Array<{ interface: string; rx_bytes: number; tx_bytes: number }>
  top_processes: Array<{ pid: number; command: string; cpu_pct: number; mem_pct: number }>
  services_status: Record<string, string>
  os_info: Record<string, unknown>
  collected_at: string
}

export type ServerMonitoringOverview = {
  server_id: number
  server_name: string
  hostname: string
  ip_address: string
  environment: EnvironmentType
  status: ServerStatus
  last_seen_at: string | null
  latest_metric: ServerMetric | null
}

export type Incident = {
  id: number
  server_id: number
  fingerprint: string
  category: string
  severity: 'critical' | 'high' | 'medium' | 'low'
  status: 'open' | 'acknowledged' | 'recovering' | 'resolved'
  title: string
  description: string
  affected_service: string
  metric_value: number | null
  threshold_value: number | null
  occurrence_count: number
  first_seen_at: string
  last_seen_at: string
  acknowledged_by: number | null
  acknowledged_at: string | null
  resolved_by: number | null
  resolved_at: string | null
  resolution_note: string
}

export type NotificationChannel = {
  id: number
  name: string
  channel_type: 'webhook' | 'log'
  target_url: string
  min_severity: 'critical' | 'high' | 'medium' | 'low'
  is_enabled: boolean
  config: Record<string, unknown>
  created_at: string
}

export type RecoveryPolicy = {
  id: number
  name: string
  description: string
  server_id: number | null
  trigger_category: 'service' | 'cpu' | 'memory' | 'disk' | 'connectivity'
  action_type: 'restart_service' | 'reload_service' | 'collect_diagnostics' | 'fetch_logs' | 'clear_tmp'
  target_service: string
  requires_approval: boolean
  max_retries: number
  cooldown_seconds: number
  is_enabled: boolean
  created_at: string
  updated_at: string
}

export type RecoveryExecution = {
  id: number
  policy_id: number | null
  incident_id: number | null
  server_id: number
  action_type: string
  target_service: string
  command_key: string
  status: string
  attempt_number: number
  max_attempts: number
  diagnostic_output: string
  execution_output: string
  verification_output: string
  error_message: string
  requested_by: number | null
  approved_by: number | null
  approved_at: string | null
  executed_at: string | null
  completed_at: string | null
  created_at: string
}

export type AIRecommendation = {
  action_type: string
  target_service: string
  reason: string
  requires_approval: boolean
}

export type AIAnalysis = {
  id: number
  server_id: number | null
  incident_id: number | null
  analysis_type: string
  prompt_summary: string
  diagnosis: string
  root_cause: string
  recommended_actions: AIRecommendation[]
  confidence: string
  provider: string
  model: string
  created_by: number | null
  created_at: string
}

export type ActivityLog = {
  id: number
  user_id: number | null
  server_id: number | null
  category: string
  action: string
  message: string
  details: Record<string, unknown>
  ip_address: string
  created_at: string
}

export type DashboardSummary = {
  total_servers: number
  online_servers: number
  offline_servers: number
  degraded_servers: number
  unknown_servers: number
  open_incidents: number
  critical_incidents: number
  pending_approvals: number
  recoveries_24h: number
  avg_cpu_pct: number
  avg_memory_pct: number
  avg_disk_pct: number
  recent_activities: ActivityLog[]
}
