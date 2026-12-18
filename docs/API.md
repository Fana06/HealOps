# HealOps REST & WebSocket API Reference

Interactive OpenAPI/Swagger documentation is available at `/docs` when the backend is running.

## Health
- `GET /` — API root status
- `GET /api/health` — Database connectivity check (`200` healthy / `503` unhealthy)

## Authentication & Users
- `GET /api/auth/setup-status` — Returns `{ "has_users": boolean }`
- `POST /api/auth/register` — Bootstrap initial admin user (only when zero users exist)
- `POST /api/auth/login` — Authenticate with username & password, returns Bearer JWT
- `POST /api/auth/logout` — Record logout audit event
- `GET /api/auth/me` — Current authenticated user profile
- `GET /api/users` *(admin)* — List users
- `POST /api/users` *(admin)* — Create user (`admin`, `operator`, `viewer`)
- `PATCH /api/users/{id}` *(admin)* — Update user role, status, or password
- `DELETE /api/users/{id}` *(admin)* — Delete user

## Dashboard & Activities
- `GET /api/dashboard/summary` — Fleet counts, open/critical incidents, pending approvals, fleet averages, recent activities
- `GET /api/activities` — Audit/activity log (`?category=&limit=`)

## Server Inventory & SSH Monitoring
- `GET /api/servers` — List servers (`?search=&environment=&status=`)
- `POST /api/servers` *(admin, operator)* — Create server (SSH credential encrypted with Fernet at rest)
- `GET /api/servers/{id}` — Server details (never returns raw credential)
- `PATCH /api/servers/{id}` *(admin, operator)* — Update server configuration
- `DELETE /api/servers/{id}` *(admin, operator)* — Delete server
- `POST /api/servers/{id}/test-ssh` *(admin, operator)* — Test SSH reachability & latency
- `POST /api/servers/{id}/collect` *(admin, operator)* — Trigger immediate SSH telemetry collection & incident evaluation
- `GET /api/monitoring/overview` — Latest telemetry snapshot for all servers
- `GET /api/servers/{id}/metrics` — Historical metrics (`?range=1h|6h|24h|7d`)

## Incidents & Alerts
- `GET /api/incidents` — List deduplicated incidents (`?status=&severity=&server_id=`)
- `GET /api/incidents/{id}` — Incident detail
- `POST /api/incidents/{id}/acknowledge` *(admin, operator)* — Acknowledge incident
- `POST /api/incidents/{id}/resolve` *(admin, operator)* — Resolve incident with note
- `GET /api/alerts/channels` — List notification channels
- `POST /api/alerts/channels` *(admin)* — Create webhook/log notification channel
- `DELETE /api/alerts/channels/{id}` *(admin)* — Delete notification channel

## Self-Healing & Recovery
- `GET /api/recovery/policies` — List recovery policies
- `POST /api/recovery/policies` *(admin, operator)* — Create recovery policy
- `PATCH /api/recovery/policies/{id}` *(admin, operator)* — Update/toggle policy
- `DELETE /api/recovery/policies/{id}` *(admin)* — Delete policy
- `GET /api/recovery/executions` — List recovery executions & verification output
- `POST /api/recovery/trigger` *(admin, operator)* — Trigger allowlisted recovery action
- `POST /api/recovery/executions/{id}/approve` *(admin, operator)* — Approve & execute pending recovery
- `POST /api/recovery/executions/{id}/reject` *(admin, operator)* — Reject pending recovery

## AI Infrastructure Intelligence
- `GET /api/ai/analyses` — List past AI diagnoses
- `POST /api/ai/analyze-incident/{incident_id}` — Diagnose incident with live telemetry context
- `POST /api/ai/analyze-logs` — Analyze pasted logs with optional server context
- `POST /api/ai/ask` — Ask infrastructure question grounded in server/incident data

## Live Stream
- `WS /ws/live?token=<jwt>` — Real-time metric updates and incident notifications
