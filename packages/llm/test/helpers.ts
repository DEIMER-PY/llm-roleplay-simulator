import type { LlmStream } from "@sim/core";

export async function drain(stream: LlmStream): Promise<string[]> {
  const out: string[] = [];
  for await (const chunk of stream.textStream) out.push(chunk);
  return out;
}

export function sseResponse(chunks: string[]): Response {
  const lines = chunks.map(
    (c, i) =>
      `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 1, model: "m", choices: [{ index: 0, delta: i === 0 ? { role: "assistant", content: c } : { content: c }, finish_reason: null }] })}\n\n`,
  );
  lines.push(
    `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", created: 1, model: "m", choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 } })}\n\n`,
    "data: [DONE]\n\n",
  );
  return new Response(lines.join(""), { headers: { "content-type": "text/event-stream" } });
}
