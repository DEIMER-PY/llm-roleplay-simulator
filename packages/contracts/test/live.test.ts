import { describe, expect, it } from "vitest";
import {
  AvatarSchema,
  MOODS,
  MoodSchema,
  ReactionSchema,
  SessionEventSchema,
  speakingBudgetMs,
  TOPIC_MAX,
  TopicSchema,
  TurnSchema,
} from "../src/index.ts";

describe("live call contracts", () => {
  it("knows the eight moods and rejects others", () => {
    expect(MOODS).toEqual([
      "neutral",
      "happy",
      "amused",
      "thinking",
      "skeptical",
      "surprised",
      "concerned",
      "annoyed",
    ]);
    expect(MoodSchema.safeParse("furious").success).toBe(false);
  });

  it("limits topics to 280 characters", () => {
    expect(TOPIC_MAX).toBe(280);
    expect(TopicSchema.safeParse("a".repeat(280)).success).toBe(true);
    expect(TopicSchema.safeParse("a".repeat(281)).success).toBe(false);
    expect(TopicSchema.safeParse("   ").success).toBe(false);
  });

  it("accepts partial avatars and the four reactions", () => {
    expect(AvatarSchema.parse({ hair: "bun" })).toEqual({ hair: "bun" });
    expect(AvatarSchema.safeParse({ skin: 9 }).success).toBe(false);
    expect(ReactionSchema.options).toEqual(["👍", "👏", "😂", "🤔"]);
  });

  it("stores mood and interruption on turns", () => {
    const turn = TurnSchema.parse({
      id: "t",
      speaker: "a",
      intent: "ask",
      text: "x",
      startedAt: 0,
      endedAt: 1,
      mood: "happy",
      interrupted: true,
    });
    expect(turn.mood).toBe("happy");
  });

  it("parses the new events", () => {
    for (const e of [
      { type: "topic.changed", seq: 1, topic: "IA en salud" },
      { type: "turn.mood", seq: 2, turnId: "t", mood: "skeptical" },
      { type: "turn.interrupted", seq: 3, turnId: "t" },
      { type: "user.reacted", seq: 4, reaction: "👏" },
    ]) {
      expect(SessionEventSchema.parse(e).type).toBe(e.type);
    }
  });
});

describe("speakingBudgetMs", () => {
  it("grows with the words and caps at 30 s", () => {
    expect(speakingBudgetMs("")).toBe(1000);
    expect(speakingBudgetMs("uno dos  tres")).toBe(2800);
    expect(speakingBudgetMs("palabra ".repeat(500))).toBe(30_000);
  });
});
