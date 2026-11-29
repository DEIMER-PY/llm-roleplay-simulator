import type { LlmStream } from "../ports.ts";

export async function collectText(stream: LlmStream): Promise<string> {
  let text = "";
  for await (const chunk of stream.textStream) text += chunk;
  return text;
}
