import { type Mood, MoodSchema } from "@sim/contracts";

const OPEN = "[[mood:";
const CLOSE = "]]";
/** A tag must show up this early; later brackets are ordinary text. */
const LOOKAHEAD = 40;

/**
 * Pulls the `[[mood:<id>]]` tag a persona puts at the start of its reply out of a text
 * stream, chunk by chunk. Text is held back only while it could still be a tag; a reply
 * without one passes through untouched.
 */
export class MoodParser {
  private buffer = "";
  private detecting = true;
  private trimLead = false;

  push(chunk: string): { text: string; mood?: Mood } {
    if (!this.detecting) return { text: this.visible(chunk) };
    this.buffer += chunk;
    const head = this.buffer.trimStart();
    const couldBeTag = head.length <= OPEN.length ? OPEN.startsWith(head) : head.startsWith(OPEN);
    if (!couldBeTag) return { text: this.release() };

    const end = head.indexOf(CLOSE);
    if (end === -1) {
      return head.length > LOOKAHEAD ? { text: this.release() } : { text: "" };
    }
    const id = head.slice(OPEN.length, end).trim();
    const parsed = MoodSchema.safeParse(id);
    this.detecting = false;
    this.buffer = "";
    this.trimLead = true;
    return {
      text: this.visible(head.slice(end + CLOSE.length)),
      mood: parsed.success ? parsed.data : "neutral",
    };
  }

  /** Call when the stream ends: returns anything still held back. */
  flush(): string {
    return this.detecting ? this.release() : "";
  }

  private release(): string {
    const text = this.buffer;
    this.buffer = "";
    this.detecting = false;
    return text;
  }

  /** Drops the whitespace between the tag and the first word. */
  private visible(text: string): string {
    if (!this.trimLead) return text;
    const trimmed = text.trimStart();
    if (trimmed) this.trimLead = false;
    return trimmed;
  }
}
