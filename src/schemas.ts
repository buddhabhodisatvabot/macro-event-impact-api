import { z } from "zod";

export const EventTypeEnum = z.enum([
  "rate_decision", "cpi_release", "gdp_release", "nfp_release",
  "earnings_season", "geopolitical", "regulatory", "liquidity_event",
  "credit_event", "commodity_shock"
]);
export const GeographyEnum = z.enum(["us", "eu", "uk", "china", "japan", "global"]);
export const SectorEnum = z.enum([
  "crypto", "equities_tech", "equities_energy", "equities_financials",
  "bonds_treasury", "bonds_corporate", "commodities_gold", "commodities_oil",
  "forex_usd", "real_estate"
]);
export const HorizonEnum = z.enum(["1d", "7d", "30d", "90d"]);
export const SentimentEnum = z.enum(["risk_on", "risk_off", "neutral", "mixed"]);
export const DirectionEnum = z.enum(["bullish", "bearish", "neutral", "volatile"]);

export const FreshnessSchema = z.object({
  last_updated: z.string().datetime(),
  staleness_ms: z.number().nonnegative(),
  confidence: z.number().min(0).max(1),
});
export const MetaSchema = z.object({ api_version: z.literal("v1"), request_id: z.string().uuid() });

// --- Request schemas ---
export const EventsRequestSchema = z.object({
  eventTypes: z.string().optional(), // comma-separated
  geography: GeographyEnum.optional().default("global"),
  horizon: HorizonEnum.optional().default("7d"),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export const ImpactVectorsRequestSchema = z.object({
  eventType: EventTypeEnum,
  geography: GeographyEnum.optional().default("global"),
  sectorSet: z.string().optional(), // comma-separated sectors
  horizon: HorizonEnum.optional().default("7d"),
});

export const ScenarioScoreRequestSchema = z.object({
  scenarioAssumptions: z.record(z.string(), z.number()),
  sectorSet: z.string().optional(),
  horizon: HorizonEnum.optional().default("30d"),
});

// --- Response subschemas ---
export const ImpactVectorSchema = z.object({
  sector: SectorEnum,
  impact_coefficient: z.number().min(-1).max(1),  // -1 = max negative, +1 = max positive
  direction: DirectionEnum,
  magnitude: z.enum(["negligible", "minor", "moderate", "significant", "severe"]),
  confidence_band: z.object({ low: z.number(), mid: z.number(), high: z.number() }),
  sensitivity_drivers: z.array(z.string()),
});

export const MacroEventSchema = z.object({
  event_id: z.string(),
  event_type: EventTypeEnum,
  title: z.string(),
  geography: GeographyEnum,
  scheduled_at: z.string().datetime(),
  impact_preview: z.object({
    expected_sentiment: SentimentEnum,
    high_impact_sectors: z.array(SectorEnum),
    market_volatility_score: z.number().min(0).max(1),
  }),
  confidence_score: z.number().min(0).max(1),
});

// --- Response schemas ---
export const EventsResponseSchema = z.object({
  geography: GeographyEnum,
  horizon: HorizonEnum,
  events: z.array(MacroEventSchema),
  market_sentiment: SentimentEnum,
  aggregate_volatility_score: z.number().min(0).max(1),
  confidence_score: z.number().min(0).max(1),
  freshness: FreshnessSchema,
  meta: MetaSchema,
});

export const ImpactVectorsResponseSchema = z.object({
  event_type: EventTypeEnum,
  geography: GeographyEnum,
  horizon: HorizonEnum,
  impact_vectors: z.array(ImpactVectorSchema),
  dominant_direction: DirectionEnum,
  scenario_sensitivity_score: z.number().min(0).max(1),
  confidence_score: z.number().min(0).max(1),
  freshness: FreshnessSchema,
  meta: MetaSchema,
});

export const ScenarioScoreSchema = z.object({
  scenario_id: z.string().uuid(),
  horizon: HorizonEnum,
  scenario_score: z.number().min(-1).max(1),
  sector_breakdown: z.array(z.object({
    sector: SectorEnum,
    projected_impact: z.number().min(-1).max(1),
    confidence: z.number().min(0).max(1),
  })),
  risk_level: z.enum(["low", "moderate", "high", "extreme"]),
  dominant_risk_factors: z.array(z.string()),
  confidence_score: z.number().min(0).max(1),
  freshness: FreshnessSchema,
  meta: MetaSchema,
});

export const ErrorResponseSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export type EventType = z.infer<typeof EventTypeEnum>;
export type Geography = z.infer<typeof GeographyEnum>;
export type Sector = z.infer<typeof SectorEnum>;
export type Horizon = z.infer<typeof HorizonEnum>;
