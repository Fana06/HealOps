import type { HealthResponse } from '../types/health'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '')

export class HealthApiError extends Error {
  readonly statusCode: number | undefined
  readonly healthResponse: HealthResponse | undefined

  constructor(
    message: string,
    statusCode?: number,
    healthResponse?: HealthResponse,
  ) {
    super(message)
    this.name = 'HealthApiError'
    this.statusCode = statusCode
    this.healthResponse = healthResponse
  }
}

function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== 'object' || value === null) return false

  const body = value as Record<string, unknown>
  return (
    (body.status === 'healthy' || body.status === 'unhealthy') &&
    (body.database === 'available' || body.database === 'unavailable')
  )
}

export async function checkHealth(
  signal?: AbortSignal,
): Promise<HealthResponse> {
  if (!API_BASE_URL) {
    throw new HealthApiError(
      'VITE_API_BASE_URL is not configured. Set it in frontend/.env.local.',
    )
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/api/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    })
  } catch (error: unknown) {
    if (signal?.aborted) throw error
    throw new HealthApiError(
      'Unable to reach the HealOps backend. Check that it is running and try again.',
    )
  }

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new HealthApiError(
      `The health endpoint returned invalid JSON (HTTP ${response.status}).`,
      response.status,
    )
  }

  if (!isHealthResponse(body)) {
    throw new HealthApiError(
      `The health endpoint returned an unexpected response (HTTP ${response.status}).`,
      response.status,
    )
  }

  if (!response.ok) {
    throw new HealthApiError(
      `The health endpoint returned HTTP ${response.status}.`,
      response.status,
      body,
    )
  }

  return body
}
