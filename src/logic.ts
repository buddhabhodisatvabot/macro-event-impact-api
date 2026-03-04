import { v4 as uuidv4 } from "uuid";
import type { EventType, Geography, Sector, Horizon } from "./schemas.ts";

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function strHash(s: string) {
  return [...s].reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0) >>> 0;
}

// Base impact coefficients: (event_type, sector) → [-1, 1]
// Positive = bullish, Negative = bearish
const BASE_IMPACTS: Record<EventType, Partial<Record<Sector, number>>> = {
  rate_decision: {
    crypto: -0.6, equities_tech: -0.5, equities_energy: 0.2,
    equities_financials: 0.4, bonds_treasury: -0.7, bonds_corporate: -0.5,
    commodities_gold: 0.3, commodities_oil: 0.0, forex_usd: 0.6, real_estate: -0.5,
  },
  cpi_release: {
    crypto: -0.3, equities_tech: -0.4, equities_energy: 0.5,
    equities_financials: -0.2, bonds_treasury: -0.6, bonds_corporate: -0.4,
    commodities_gold: 0.5, commodities_oil: 0.4, forex_usd: 0.4, real_estate: -0.3,
  },
  gdp_release: {
    crypto: 0.2, equities_tech: 0.5, equities_energy: 0.4,
    equities_financials: 0.5, bonds_treasury: 0.2, bonds_corporate: 0.4,
    commodities_gold: -0.2, commodities_oil: 0.3, forex_usd: 0.3, real_estate: 0.4,
  },
  nfp_release: {
    crypto: 0.1, equities_tech: 0.3, equities_energy: 0.2,
    equities_financials: 0.4, bonds_treasury: -0.3, bonds_corporate: 0.2,
    commodities_gold: -0.2, commodities_oil: 0.1, forex_usd: 0.5, real_estate: 0.3,
  },
  earnings_season: {
    crypto: 0.1, equities_tech: 0.7, equities_energy: 0.4,
    equities_financials: 0.6, bonds_treasury: 0.0, bonds_corporate: 0.2,
    commodities_gold: -0.1, commodities_oil: 0.0, forex_usd: 0.1, real_estate: 0.2,
  },
  geopolitical: {
    crypto: 0.2, equities_tech: -0.4, equities_energy: 0.6,
    equities_financials: -0.3, bonds_treasury: 0.5, bonds_corporate: -0.3,
    commodities_gold: 0.7, commodities_oil: 0.8, forex_usd: 0.3, real_estate: -0.2,
  },
  regulatory: {
    crypto: -0.8, equities_tech: -0.3, equities_energy: -0.2,
    equities_financials: -0.4, bonds_treasury: 0.1, bonds_corporate: -0.2,
    commodities_gold: 0.1, commodities_oil: -0.3, forex_usd: 0.0, real_estate: -0.3,
  },
  liquidity_event: {
    crypto: 0.5, equities_tech: 0.4, equities_energy: 0.2,
    equities_financials: 0.3, bonds_treasury: -0.2, bonds_corporate: 0.3,
    commodities_gold: 0.1, commodities_oil: 0.1, forex_usd: -0.3, real_estate: 0.3,
  },
  credit_event: {
    crypto: -0.4, equities_tech: -0.5, equities_energy: -0.3,
    equities_financials: -0.8, bonds_treasury: 0.6, bonds_corporate: -0.7,
    commodities_gold: 0.5, commodities_oil: -0.2, forex_usd: 0.4, real_estate: -0.5,
  },
  commodity_shock: {
    crypto: -0.1, equities_tech: -0.2, equities_energy: 0.7,
    equities_financials: -0.1, bonds_treasury: -0.1, bonds_corporate: -0.2,
    commodities_gold: 0.3, commodities_oil: 0.9, forex_usd: 0.1, real_estate: -0.1,
  },
};

const GEO_MULTIPLIER: Record<Geography, number> = {
  us: 1.0, global: 0.9, eu: 0.7, uk: 0.5, china: 0.6, japan: 0.4
};

const HORIZON_DECAY: Record<Horizon, number> = {
  "1d": 1.0, "7d": 0.85, "30d": 0.65, "90d": 0.40
};

const ALL_SECTORS: Sector[] = [
  "crypto", "equities_tech", "equities_energy", "equities_financials",
  "bonds_treasury", "bonds_corporate", "commodities_gold", "commodities_oil",
  "forex_usd", "real_estate"
];

function magnitudeLabel(abs: number): "negligible" | "minor" | "moderate" | "significant" | "severe" {
  if (abs < 0.1) return "negligible";
  if (abs < 0.3) return "minor";
  if (abs < 0.5) return "moderate";
  if (abs < 0.75) return "significant";
  return "severe";
}

function directionLabel(coeff: number): "bullish" | "bearish" | "neutral" | "volatile" {
  if (Math.abs(coeff) < 0.1) return "neutral";
  return coeff > 0 ? "bullish" : "bearish";
}

const SENSITIVITY_DRIVERS: Record<EventType, string[]> = {
  rate_decision: ["fed_funds_rate", "yield_curve", "dollar_index", "risk_premium"],
  cpi_release: ["inflation_expectations", "real_yields", "commodity_basket", "wage_growth"],
  gdp_release: ["growth_momentum", "corporate_earnings", "employment", "consumer_spending"],
  nfp_release: ["employment_rate", "wage_inflation", "consumer_confidence", "fed_trajectory"],
  earnings_season: ["eps_surprise", "revenue_guidance", "margin_expansion", "sector_rotation"],
  geopolitical: ["safe_haven_flows", "supply_chain_risk", "energy_security", "sanctions"],
  regulatory: ["compliance_cost", "market_access", "innovation_constraint", "capital_requirements"],
  liquidity_event: ["credit_availability", "risk_appetite", "leverage_ratios", "carry_trade"],
  credit_event: ["default_risk", "contagion", "counterparty_exposure", "credit_spreads"],
  commodity_shock: ["supply_disruption", "energy_costs", "input_inflation", "trade_balance"],
};

export function computeImpactVectors(eventType: EventType, geography: Geography, sectors: Sector[], horizon: Horizon) {
  const geoMult = GEO_MULTIPLIER[geography];
  const horizonDecay = HORIZON_DECAY[horizon];
  const baseMap = BASE_IMPACTS[eventType];
  const seed = strHash(`${eventType}:${geography}:${horizon}`);
  const rng = mulberry32(seed);

  const drivers = SENSITIVITY_DRIVERS[eventType];

  const vectors = sectors.map(sector => {
    const baseCoeff = baseMap[sector] ?? 0;
    const jitter = (rng() - 0.5) * 0.1;
    const coeff = Math.max(-1, Math.min(1, baseCoeff * geoMult * horizonDecay + jitter));
    const abs = Math.abs(coeff);
    const bandWidth = 0.1 + rng() * 0.1;

    return {
      sector,
      impact_coefficient: Math.round(coeff * 1000) / 1000,
      direction: directionLabel(coeff),
      magnitude: magnitudeLabel(abs),
      confidence_band: {
        low: Math.round(Math.max(-1, coeff - bandWidth) * 1000) / 1000,
        mid: Math.round(coeff * 1000) / 1000,
        high: Math.round(Math.min(1, coeff + bandWidth) * 1000) / 1000,
      },
      sensitivity_drivers: drivers.slice(0, 2 + Math.floor(rng() * 2)),
    };
  });

  const avgCoeff = vectors.reduce((s, v) => s + v.impact_coefficient, 0) / vectors.length;
  const dominant = directionLabel(avgCoeff);
  const sensitivity = Math.round(vectors.reduce((s, v) => s + Math.abs(v.impact_coefficient), 0) / vectors.length * 1000) / 1000;
  const confidence = Math.round((0.7 + rng() * 0.25) * 100) / 100;

  return { impact_vectors: vectors, dominant_direction: dominant, scenario_sensitivity_score: Math.min(1, sensitivity), confidence_score: confidence };
}

const EVENT_TITLES: Record<EventType, (geo: Geography) => string> = {
  rate_decision:   geo => `${geo.toUpperCase()} Central Bank Rate Decision`,
  cpi_release:     geo => `${geo.toUpperCase()} Consumer Price Index Release`,
  gdp_release:     geo => `${geo.toUpperCase()} GDP Growth Quarterly Report`,
  nfp_release:     geo => `${geo.toUpperCase()} Non-Farm Payrolls Report`,
  earnings_season: geo => `${geo.toUpperCase()} Q4 Earnings Season Open`,
  geopolitical:    geo => `${geo.toUpperCase()} Geopolitical Tension Update`,
  regulatory:      geo => `${geo.toUpperCase()} Regulatory Framework Announcement`,
  liquidity_event: geo => `Global Liquidity Injection Event`,
  credit_event:    geo => `${geo.toUpperCase()} Sovereign Credit Review`,
  commodity_shock: geo => `Global Commodity Supply Shock`,
};

export function computeEvents(geography: Geography, horizon: Horizon, eventTypes: EventType[], limit: number) {
  const seed = strHash(`events:${geography}:${horizon}`);
  const rng = mulberry32(seed);
  const now = Date.now();
  const horizonMs: Record<Horizon, number> = { "1d": 86400000, "7d": 604800000, "30d": 2592000000, "90d": 7776000000 };

  const types = eventTypes.length > 0 ? eventTypes : (Object.keys(EVENT_TITLES) as EventType[]);

  const events = types.slice(0, limit).map((eventType, i) => {
    const offset = rng() * horizonMs[horizon];
    const scheduled = new Date(now + offset);
    const geoForEvent = geography === "global" ? (["us", "eu", "uk", "china"] as Geography[])[Math.floor(rng() * 4)] : geography;
    const highImpact = ALL_SECTORS.filter(() => rng() > 0.6).slice(0, 3) as Sector[];
    const volatility = Math.round((0.3 + rng() * 0.6) * 100) / 100;
    const sentiments: ("risk_on" | "risk_off" | "neutral" | "mixed")[] = ["risk_on", "risk_off", "neutral", "mixed"];

    return {
      event_id: `evt_${strHash(`${eventType}:${i}:${geography}`).toString(16).padStart(8, "0")}`,
      event_type: eventType,
      title: EVENT_TITLES[eventType](geoForEvent),
      geography: geoForEvent,
      scheduled_at: scheduled.toISOString(),
      impact_preview: {
        expected_sentiment: sentiments[Math.floor(rng() * 4)],
        high_impact_sectors: highImpact.length > 0 ? highImpact : ["equities_tech" as Sector],
        market_volatility_score: volatility,
      },
      confidence_score: Math.round((0.65 + rng() * 0.3) * 100) / 100,
    };
  });

  const avgVol = events.reduce((s, e) => s + e.impact_preview.market_volatility_score, 0) / events.length;
  const sentiments: ("risk_on" | "risk_off" | "neutral" | "mixed")[] = ["risk_on", "risk_off", "neutral", "mixed"];
  const domSentiment = sentiments[Math.floor(mulberry32(seed + 99)() * 4)];

  return {
    events,
    market_sentiment: domSentiment,
    aggregate_volatility_score: Math.round(avgVol * 100) / 100,
    confidence_score: Math.round((0.7 + mulberry32(seed + 77)() * 0.25) * 100) / 100,
  };
}

export function computeScenarioScore(
  assumptions: Record<string, number>,
  sectors: Sector[],
  horizon: Horizon
) {
  const seed = strHash(`scenario:${horizon}:${JSON.stringify(Object.keys(assumptions).sort())}`);
  const rng = mulberry32(seed);

  // Score = weighted sum of assumption values, normalized
  const values = Object.values(assumptions);
  const rawScore = values.reduce((s, v) => s + v, 0) / Math.max(1, values.length);
  const normalizedScore = Math.max(-1, Math.min(1, rawScore));

  const sectorBreakdown = sectors.map(sector => ({
    sector,
    projected_impact: Math.round(Math.max(-1, Math.min(1, normalizedScore * (0.5 + rng() * 1.0))) * 1000) / 1000,
    confidence: Math.round((0.6 + rng() * 0.35) * 100) / 100,
  }));

  const abs = Math.abs(normalizedScore);
  const riskLevel = abs < 0.25 ? "low" : abs < 0.5 ? "moderate" : abs < 0.75 ? "high" : "extreme";
  const riskFactors = Object.keys(assumptions).slice(0, 3);

  return {
    scenario_score: Math.round(normalizedScore * 1000) / 1000,
    sector_breakdown: sectorBreakdown,
    risk_level: riskLevel as "low" | "moderate" | "high" | "extreme",
    dominant_risk_factors: riskFactors,
    confidence_score: Math.round((0.65 + rng() * 0.3) * 100) / 100,
  };
}
