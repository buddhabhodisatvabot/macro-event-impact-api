import { describe, it, expect } from "bun:test";
import { EventsRequestSchema, ImpactVectorsRequestSchema, ScenarioScoreRequestSchema, ErrorResponseSchema } from "../src/schemas.ts";

describe("Contract: Request schemas", () => {
  it("EventsRequest defaults geography=global, horizon=7d, limit=10", () => {
    const r = EventsRequestSchema.parse({});
    expect(r.geography).toBe("global");
    expect(r.horizon).toBe("7d");
    expect(r.limit).toBe(10);
  });

  it("EventsRequest accepts valid geography", () => {
    for (const geo of ["us", "eu", "uk", "china", "japan", "global"]) {
      expect(() => EventsRequestSchema.parse({ geography: geo })).not.toThrow();
    }
  });

  it("EventsRequest rejects invalid geography", () => {
    expect(() => EventsRequestSchema.parse({ geography: "australia" })).toThrow();
  });

  it("EventsRequest rejects limit > 50", () => {
    expect(() => EventsRequestSchema.parse({ limit: 100 })).toThrow();
  });

  it("ImpactVectorsRequest requires eventType", () => {
    expect(() => ImpactVectorsRequestSchema.parse({})).toThrow();
  });

  it("ImpactVectorsRequest accepts all event types", () => {
    for (const et of ["rate_decision", "cpi_release", "gdp_release", "nfp_release", "earnings_season", "geopolitical", "regulatory", "liquidity_event", "credit_event", "commodity_shock"]) {
      expect(() => ImpactVectorsRequestSchema.parse({ eventType: et })).not.toThrow();
    }
  });

  it("ImpactVectorsRequest defaults geography=global, horizon=7d", () => {
    const r = ImpactVectorsRequestSchema.parse({ eventType: "rate_decision" });
    expect(r.geography).toBe("global");
    expect(r.horizon).toBe("7d");
  });

  it("ScenarioScoreRequest accepts assumptions map", () => {
    const r = ScenarioScoreRequestSchema.parse({ scenarioAssumptions: { rate_hike: 0.5, inflation: 0.3 } });
    expect(r.scenarioAssumptions.rate_hike).toBe(0.5);
  });

  it("ScenarioScoreRequest rejects invalid horizon", () => {
    expect(() => ScenarioScoreRequestSchema.parse({ scenarioAssumptions: {}, horizon: "180d" })).toThrow();
  });

  it("Error envelope validates", () => {
    const e = ErrorResponseSchema.parse({ error: { code: "PAYMENT_REQUIRED", message: "Pay" } });
    expect(e.error.code).toBe("PAYMENT_REQUIRED");
  });
});
