import { generateText } from "ai";
import { afterEach, expect, it, vi } from "vitest";
import { buildChatAgentModel, getOpenRouterAccess } from "./openrouter";

const gatewayEnv = {
  OPENROUTER_API_KEY: "key",
  OPENROUTER_BASE_URL: "https://gateway.example/v1",
  OPENROUTER_HEADERS: JSON.stringify({ "CF-Access-Client-Id": "client" }),
};

function completion(message: Record<string, unknown>) {
  return Response.json({
    id: "resp_1",
    model: "gpt-5.6-luna",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: "ok", ...message },
        finish_reason: "stop",
      },
    ],
    usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 },
  });
}

async function completeThrough(env: object, response: Response) {
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(response);
  const access = getOpenRouterAccess(env);
  if (!access) throw new Error("no OpenRouter access");
  const result = await generateText({
    model: buildChatAgentModel(access, "gpt-5.6-luna", "low"),
    prompt: "hi",
  });
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  return { url, headers: new Headers(init?.headers), text: result.text };
}

afterEach(() => {
  vi.restoreAllMocks();
});

it("sends the configured headers to an OpenAI-compatible gateway and reads its null fields", async () => {
  const call = await completeThrough(
    gatewayEnv,
    completion({ reasoning_content: null, tool_calls: null }),
  );

  expect(call.url).toBe("https://gateway.example/v1/chat/completions");
  expect(call.headers.get("CF-Access-Client-Id")).toBe("client");
  expect(call.text).toBe("ok");
});

it("sends no gateway headers to OpenRouter itself", async () => {
  const call = await completeThrough(
    {
      OPENROUTER_API_KEY: "key",
      OPENROUTER_HEADERS: gatewayEnv.OPENROUTER_HEADERS,
    },
    completion({}),
  );

  expect(call.url).toBe("https://openrouter.ai/api/v1/chat/completions");
  expect(call.headers.get("CF-Access-Client-Id")).toBeNull();
});
