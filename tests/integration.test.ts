import { describe, it, expect } from "bun:test";
import app from "../src/app.ts";

const PAY = "valid-test-proof";
const get = (path: string, pay?: string) => app.request(path, { headers: pay ? { "X-402-Payment": pay } : {} });
const post = (path: string, body: any, pay?: string) =>
  app.request(path, { method: "POST", headers: { "Content-Type": "application/json", ...(pay ? { "X-402-Payment": pay } : {}) }, body: JSON.stringify(body) });

describe("x402 Paywall", () => {
  it("events → 402 without payment", async () => {
    expect((await get("/v1/macro/events")).status).toBe(402);
  });
  it("impact-vectors → 402 without payment", async () => {
    expect((await get("/v1/macro/impact-vectors?eventType=rate_decision")).status).toBe(402);
  });
  it("scenario-score → 402 without payment", async () => {
    expect((await post("/v1/macro/scenario-score", { scenarioAssumptions: { x: 0.5 } })).status).toBe(402);
  });
  it("402 error has PAYMENT_REQUIRED code", async () => {
    const b = await (await get("/v1/macro/events")).json();
    expect(b.error.code).toBe("PAYMENT_REQUIRED");
  });
});

describe("GET /v1/macro/events", () => {
  it("Returns valid events with payment", async () => {
    const r = await get("/v1/macro/events?geography=us&horizon=7d", PAY);
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b.geography).toBe("us");
    expect(b.horizon).toBe("7d");
    expect(Array.isArray(b.events)).toBe(true);
    expect(b.events.length).toBeGreaterThan(0);
    expect(b.market_sentiment).toBeDefined();
    expect(b.aggregate_volatility_score).toBeGreaterThanOrEqual(0);
    expect(b.meta.api_version).toBe("v1");
    expect(b.freshness).toBeDefined();
  });

  it("Returns 400 on invalid geography", async () => {
    expect((await get("/v1/macro/events?geography=mars", PAY)).status).toBe(400);
  });

  it("Respects limit parameter", async () => {
    const b = await (await get("/v1/macro/events?limit=3", PAY)).json();
    expect(b.events.length).toBeLessThanOrEqual(3);
  });

  it("Works for all geographies", async () => {
    for (const geo of ["us", "eu", "uk", "china", "japan", "global"]) {
      expect((await get(`/v1/macro/events?geography=${geo}`, PAY)).status).toBe(200);
    }
  });

  it("Each event has required fields", async () => {
    const b = await (await get("/v1/macro/events", PAY)).json();
    for (const e of b.events) {
      expect(e.event_id).toMatch(/^evt_/);
      expect(e.event_type).toBeDefined();
      expect(e.title).toBeDefined();
      expect(e.scheduled_at).toBeDefined();
      expect(e.impact_preview).toBeDefined();
      expect(e.confidence_score).toBeGreaterThan(0);
    }
  });
});

describe("GET /v1/macro/impact-vectors", () => {
  it("Returns valid vectors with payment", async () => {
    const r = await get("/v1/macro/impact-vectors?eventType=rate_decision&geography=us", PAY);
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b.event_type).toBe("rate_decision");
    expect(b.impact_vectors.length).toBeGreaterThan(0);
    expect(b.dominant_direction).toBeDefined();
    expect(b.scenario_sensitivity_score).toBeGreaterThanOrEqual(0);
    expect(b.meta.api_version).toBe("v1");
  });

  it("Returns 400 when eventType is missing", async () => {
    expect((await get("/v1/macro/impact-vectors?geography=us", PAY)).status).toBe(400);
  });

  it("Works for all event types", async () => {
    for (const et of ["rate_decision", "cpi_release", "geopolitical", "regulatory", "liquidity_event"]) {
      expect((await get(`/v1/macro/impact-vectors?eventType=${et}`, PAY)).status).toBe(200);
    }
  });

  it("Returns unique request_id each call", async () => {
    const a = await (await get("/v1/macro/impact-vectors?eventType=rate_decision", PAY)).json();
    const b = await (await get("/v1/macro/impact-vectors?eventType=rate_decision", PAY)).json();
    expect(a.meta.request_id).not.toBe(b.meta.request_id);
  });
});

describe("POST /v1/macro/scenario-score", () => {
  it("Returns valid score with payment", async () => {
    const r = await post("/v1/macro/scenario-score", {
      scenarioAssumptions: { rate_hike: 0.5, inflation: 0.3, gdp_slowdown: -0.2 },
      horizon: "30d"
    }, PAY);
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b.scenario_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(b.scenario_score).toBeGreaterThanOrEqual(-1);
    expect(b.scenario_score).toBeLessThanOrEqual(1);
    expect(Array.isArray(b.sector_breakdown)).toBe(true);
    expect(b.risk_level).toBeDefined();
    expect(b.dominant_risk_factors).toBeDefined();
    expect(b.meta.api_version).toBe("v1");
  });

  it("Returns 400 on invalid JSON", async () => {
    const r = await app.request("/v1/macro/scenario-score", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-402-Payment": PAY },
      body: "not-json",
    });
    expect(r.status).toBe(400);
  });

  it("Returns 400 on invalid horizon", async () => {
    expect((await post("/v1/macro/scenario-score", { scenarioAssumptions: {}, horizon: "999d" }, PAY)).status).toBe(400);
  });
});

describe("Health & Performance", () => {
  it("GET /health returns ok", async () => {
    expect((await (await get("/health")).json()).status).toBe("ok");
  });

  it("P95 response time <= 500ms", async () => {
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const s = performance.now();
      await get("/v1/macro/impact-vectors?eventType=rate_decision&geography=us", PAY);
      times.push(performance.now() - s);
    }
    times.sort((a, b) => a - b);
    expect(times[Math.floor(times.length * 0.95)]).toBeLessThan(500);
  });
});
