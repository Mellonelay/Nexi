import type { ReferenceObject, SchemaObject } from "@nestjs/swagger";

/** Reusable OpenAPI wire metadata; these are not runtime validators. */
export const wireString: SchemaObject = { type: "string" };
export const wireNullableString: SchemaObject = { type: "string", nullable: true };
export const wireInteger: SchemaObject = { type: "integer" };
export const wireNullableInteger: SchemaObject = { type: "integer", nullable: true };
export const wireBoolean: SchemaObject = { type: "boolean" };
export const wireSqliteBoolean: SchemaObject = { oneOf: [{ type: "integer", enum: [0, 1] }, { type: "boolean" }] };

export function wireObject(
  properties: Record<string, SchemaObject | ReferenceObject>,
  required = Object.keys(properties),
  additionalProperties = true,
): SchemaObject {
  return { type: "object", required, properties, additionalProperties };
}

export function wireArray(items: SchemaObject | ReferenceObject): SchemaObject {
  return { type: "array", items };
}
