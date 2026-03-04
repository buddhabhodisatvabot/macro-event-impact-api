import { Hono } from "hono";
import { v4 as uuidv4 } from "uuid";
import { EventsRequestSchema, ImpactVectorsRequestSchema, ScenarioScoreRequestSchema, EventTypeEnum, SectorEnum } from "./schemas.ts";
import { computeEvents, computeImpactVectors, computeScenarioScore } from "./logic.ts";
import { getFreshness, recordFetch } from "./freshness.ts";
import type { EventType, Sector } from "./schemas.ts";

const app = new Hono();
const meta = () => ({ api_version: "v1" as const, request_id: uuidv4() });

function requirePayment(c: any, next: () => any) {
  if (!c.req.header("X-402-Payment"))
    return c.json({ error: { code: "PAYMENT_REQUIRED", message: "Include X-402-Payment header with valid proof." } }, 402);
  return next();
}

function parseQuery(c: any) { return Object.fromEntries(new URL(c.req.url).searchParams); }

function parseCsvEnum<T>(csv: string | undefined, enumObj: any, fallback: T[]): T[] {
  if (!csv) return fallback;
  return csv.split(",").map(s => s.trim()).filter(s => enumObj.options.includes(s)) as T[];
}

const ALL_EVENT_TYPES = EventTypeEnum.options as EventType[];
const ALL_SECTORS = SectorEnum.options as Sector[];

// GET /v1/macro/events
app.get("/v1/macro/events", c => requirePayment(c, () => {
  const p = EventsRequestSchema.safeParse(parseQuery(c));
  if (!p.success) return c.json({ error: { code: "INVALID_REQUEST", message: p.error.message } }, 400);
  const { geography, horizon, limit, eventTypes } = p.data;
  const types = parseCsvEnum<EventType>(eventTypes, EventTypeEnum, ALL_EVENT_TYPES);
  const key = `events:${geography}:${horizon}`;
  recordFetch(key);
  const result = computeEvents(geography, horizon, types, limit);
  return c.json({ geography, horizon, ...result, freshness: getFreshness(key), meta: meta() });
}));

// GET /v1/macro/impact-vectors
app.get("/v1/macro/impact-vectors", c => requirePayment(c, () => {
  const p = ImpactVectorsRequestSchema.safeParse(parseQuery(c));
  if (!p.success) return c.json({ error: { code: "INVALID_REQUEST", message: p.error.message } }, 400);
  const { eventType, geography, sectorSet, horizon } = p.data;
  const sectors = parseCsvEnum<Sector>(sectorSet, SectorEnum, ALL_SECTORS);
  const key = `impact:${eventType}:${geography}:${horizon}`;
  recordFetch(key);
  const result = computeImpactVectors(eventType, geography, sectors, horizon);
  return c.json({ event_type: eventType, geography, horizon, ...result, freshness: getFreshness(key), meta: meta() });
}));

// POST /v1/macro/scenario-score
app.post("/v1/macro/scenario-score", async c => requirePayment(c, async () => {
  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: { code: "INVALID_REQUEST", message: "Invalid JSON body" } }, 400); }
  const p = ScenarioScoreRequestSchema.safeParse(body);
  if (!p.success) return c.json({ error: { code: "INVALID_REQUEST", message: p.error.message } }, 400);
  const { scenarioAssumptions, sectorSet, horizon } = p.data;
  const sectors = parseCsvEnum<Sector>(sectorSet, SectorEnum, ALL_SECTORS.slice(0, 5));
  const key = `scenario:${horizon}`;
  recordFetch(key);
  const result = computeScenarioScore(scenarioAssumptions, sectors, horizon);
  return c.json({ scenario_id: uuidv4(), horizon, ...result, freshness: getFreshness(key), meta: meta() });
}));

app.get("/health", c => c.json({ status: "ok", version: "1.0.0" }));

export default app;

if (import.meta.main) {
  Bun.serve({ fetch: app.fetch, port: parseInt(process.env.PORT || "3000") });
  console.log("Macro Event Impact API running");
}
