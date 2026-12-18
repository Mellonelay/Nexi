import type { FeatureFlag } from "../types";

type PersistedFeatureFlag = FeatureFlag & { persistedEnvironment: string };

export function readFeatureFlags(payload: unknown): PersistedFeatureFlag[] {
  if (!Array.isArray(payload)) throw new Error("Feature flag settings are unavailable.");
  return payload.map((item: unknown) => {
    if (!item || typeof item !== "object") throw new Error("Invalid feature flag settings.");
    const row = item as Record<string, unknown>;
    const environment = row.environment;
    const env = typeof environment === "string" ? environment.trim().toUpperCase() : "";
    const enabled = row.enabled;
    if (typeof row.key !== "string" || !row.key.trim() || typeof row.updatedAt !== "string"
      || !row.updatedAt.trim() || typeof environment !== "string"
      || (env !== "DEVELOPMENT" && env !== "SANDBOX" && env !== "PRODUCTION")
      || (enabled !== true && enabled !== false && enabled !== 0 && enabled !== 1)) {
      throw new Error("Invalid feature flag settings.");
    }
    return {
      key: row.key, enabled: enabled === true || enabled === 1,
      env, persistedEnvironment: environment, updatedAt: row.updatedAt,
      description: typeof row.description === "string" ? row.description : "",
    };
  });
}

/** The NestJS UpdateFeatureFlagDto supports state and environment, not targeting. */
export function buildFeatureFlagUpdate(
  current: Pick<FeatureFlag, "key" | "enabled"> & { persistedEnvironment?: string },
  patch: Partial<Pick<FeatureFlag, "description" | "enabled" | "env" | "rolloutPct" | "roleTargets" | "userTargets">>,
  reason: string,
) {
  if (["description", "rolloutPct", "roleTargets", "userTargets"].some((field) => Object.hasOwn(patch, field))) {
    throw new Error("Feature flag rollout and targeting edits are not supported by the current NEXI API");
  }
  return {
    key: current.key,
    enabled: patch.enabled ?? current.enabled,
    environment: patch.env ?? current.persistedEnvironment,
    reason,
  };
}
