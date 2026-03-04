# Macro Event Impact Vector API

Macro Event Impact Vector API for Agents — [daydreamsai/lucid-agents#186](https://github.com/daydreamsai/lucid-agents/issues/186)

## Endpoints

| Endpoint | Description |
|----------|-------------|
| `GET /v1/macro/events` | Event feed with impact preview |
| `GET /v1/macro/impact-vectors` | Per-sector impact vectors for a given event type |
| `POST /v1/macro/scenario-score` | Custom scenario scoring |
| `GET /health` | Health check |

## Quick Start

```bash
bun install && bun test   # 46 tests
bun run dev               # port 3000
```

```bash
# Impact vectors for rate decision → all sectors
curl -H "X-402-Payment: proof" \
  "http://localhost:3000/v1/macro/impact-vectors?eventType=rate_decision&geography=us"

# Scenario score
curl -X POST -H "X-402-Payment: proof" -H "Content-Type: application/json" \
  -d '{"scenarioAssumptions":{"rate_hike":0.5,"inflation":0.3},"horizon":"30d"}' \
  http://localhost:3000/v1/macro/scenario-score
```
