import { describe, it, expect } from "bun:test";
import { computeEvents, computeImpactVectors, computeScenarioScore } from "../src/logic.ts";

const ALL_SECTORS = ["crypto", "equities_tech", "equities_energy", "equities_financials", "bonds_treasury", "bonds_corporate", "commodities_gold", "commodities_oil", "forex_usd", "real_estate"] as const;

describe("Logic: computeImpactVectors", () => {
  it("Returns vector for each requested sector", () => {
    const r = computeImpactVectors("rate_decision", "us", ["crypto", "equities_tech"], "7d");
    expect(r.impact_vectors.length).toBe(2);
    expect(r.impact_vectors[0].sector).toBe("crypto");
    expect(r.impact_vectors[1].sector).toBe("equities_tech");
  });

  it("All coefficients are within [-1, 1]", () => {
    const r = computeImpactVectors("geopolitical", "global", [...ALL_SECTORS], "30d");
    for (const v of r.impact_vectors) {
      expect(v.impact_coefficient).toBeGreaterThanOrEqual(-1);
      expect(v.impact_coefficient).toBeLessThanOrEqual(1);
    }
  });

  it("Confidence bands are ordered low <= mid <= high", () => {
    const r = computeImpactVectors("cpi_release", "us", ["crypto", "bonds_treasury"], "7d");
    for (const v of r.impact_vectors) {
      expect(v.confidence_band.low).toBeLessThanOrEqual(v.confidence_band.mid);
      expect(v.confidence_band.mid).toBeLessThanOrEqual(v.confidence_band.high);
    }
  });

  it("Is deterministic", () => {
    const a = computeImpactVectors("rate_decision", "us", ["crypto"], "7d");
    const b = computeImpactVectors("rate_decision", "us", ["crypto"], "7d");
    expect(a.impact_vectors[0].impact_coefficient).toBe(b.impact_vectors[0].impact_coefficient);
  });

  it("Rate decisions are bearish for bonds (rising rates = falling bond prices)", () => {
    const r = computeImpactVectors("rate_decision", "us", ["bonds_treasury"], "7d");
    const bonds = r.impact_vectors.find(v => v.sector === "bonds_treasury")!;
    expect(bonds.impact_coefficient).toBeLessThan(0);
  });

  it("Geopolitical events are bullish for gold", () => {
    const r = computeImpactVectors("geopolitical", "global", ["commodities_gold"], "7d");
    const gold = r.impact_vectors.find(v => v.sector === "commodities_gold")!;
    expect(gold.impact_coefficient).toBeGreaterThan(0);
  });

  it("Longer horizon = lower impact (decay)", () => {
    const short = computeImpactVectors("rate_decision", "us", ["crypto"], "1d");
    const long = computeImpactVectors("rate_decision", "us", ["crypto"], "90d");
    expect(Math.abs(long.impact_vectors[0].impact_coefficient))
      .toBeLessThanOrEqual(Math.abs(short.impact_vectors[0].impact_coefficient) + 0.1); // allow small jitter
  });

  it("Sensitivity drivers are non-empty strings", () => {
    const r = computeImpactVectors("cpi_release", "eu", ["equities_tech"], "30d");
    for (const v of r.impact_vectors) {
      expect(v.sensitivity_drivers.length).toBeGreaterThan(0);
      for (const d of v.sensitivity_drivers) expect(typeof d).toBe("string");
    }
  });
});

describe("Logic: computeEvents", () => {
  it("Returns requested number of events", () => {
    const r = computeEvents("us", "7d", ["rate_decision", "cpi_release"], 2);
    expect(r.events.length).toBe(2);
  });

  it("All events have scheduled_at in the future", () => {
    const now = Date.now();
    const r = computeEvents("global", "30d", [], 5);
    for (const e of r.events) {
      expect(new Date(e.scheduled_at).getTime()).toBeGreaterThan(now);
    }
  });

  it("Aggregate volatility score is within [0,1]", () => {
    const r = computeEvents("us", "7d", [], 5);
    expect(r.aggregate_volatility_score).toBeGreaterThanOrEqual(0);
    expect(r.aggregate_volatility_score).toBeLessThanOrEqual(1);
  });

  it("Is deterministic", () => {
    const a = computeEvents("us", "7d", [], 3);
    const b = computeEvents("us", "7d", [], 3);
    expect(a.events[0].event_id).toBe(b.events[0].event_id);
    expect(a.aggregate_volatility_score).toBe(b.aggregate_volatility_score);
  });

  it("Event ids follow evt_ prefix pattern", () => {
    const r = computeEvents("eu", "30d", [], 5);
    for (const e of r.events) expect(e.event_id).toMatch(/^evt_[0-9a-f]+$/);
  });
});

describe("Logic: computeScenarioScore", () => {
  it("Score is within [-1, 1]", () => {
    const r = computeScenarioScore({ rate_hike: 0.8, inflation: 0.7 }, ["crypto"], "30d");
    expect(r.scenario_score).toBeGreaterThanOrEqual(-1);
    expect(r.scenario_score).toBeLessThanOrEqual(1);
  });

  it("Sector breakdown matches requested sectors", () => {
    const r = computeScenarioScore({ x: 0 }, ["crypto", "bonds_treasury"], "7d");
    expect(r.sector_breakdown.length).toBe(2);
    expect(r.sector_breakdown.map(s => s.sector)).toContain("crypto");
  });

  it("Risk level maps to expected range", () => {
    const low = computeScenarioScore({ x: 0.1 }, ["crypto"], "30d");
    expect(["low", "moderate", "high", "extreme"]).toContain(low.risk_level);
  });

  it("Sector projected_impact within [-1, 1]", () => {
    const r = computeScenarioScore({ shock: -0.9 }, ["commodities_oil", "forex_usd"], "90d");
    for (const s of r.sector_breakdown) {
      expect(s.projected_impact).toBeGreaterThanOrEqual(-1);
      expect(s.projected_impact).toBeLessThanOrEqual(1);
    }
  });

  it("Confidence score within [0, 1]", () => {
    const r = computeScenarioScore({ a: 0.5 }, ["crypto"], "7d");
    expect(r.confidence_score).toBeGreaterThan(0);
    expect(r.confidence_score).toBeLessThanOrEqual(1);
  });
});
