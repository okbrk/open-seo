import { z } from "zod";
import { getEnvValueSync } from "@/server/lib/runtime-env";

const gatewayHeadersSchema = z.record(z.string(), z.string());

export type OpenAiCompatibleGatewaySettings = {
  headers?: Record<string, string>;
  fetch?: typeof fetch;
};

export function openAiCompatibleGatewaySettings(
  env: object,
): OpenAiCompatibleGatewaySettings {
  if (!getEnvValueSync(env, "OPENROUTER_BASE_URL")) return {};
  const headers = getEnvValueSync(env, "OPENROUTER_HEADERS");
  return {
    headers: headers ? gatewayHeadersSchema.parse(JSON.parse(headers)) : {},
    fetch: fetchWithoutNullFields,
  };
}

async function fetchWithoutNullFields(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(input, init);
  if (!response.headers.get("content-type")?.includes("application/json")) {
    return response;
  }
  const body: unknown = JSON.parse(await response.text(), dropNullFields);
  return Response.json(body, {
    status: response.status,
    statusText: response.statusText,
  });
}

function dropNullFields(_key: string, value: unknown): unknown {
  return value === null ? undefined : value;
}
