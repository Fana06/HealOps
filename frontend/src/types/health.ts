export type HealthStatus = 'healthy' | 'unhealthy'
export type DatabaseStatus = 'available' | 'unavailable'

export type HealthResponse = {
  status: HealthStatus
  database: DatabaseStatus
}
