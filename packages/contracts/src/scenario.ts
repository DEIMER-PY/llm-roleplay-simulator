import { z } from "zod";
import { LanguageSchema, LocalizedTextSchema } from "./language.ts";
import { PersonaDefinitionSchema } from "./persona.ts";

/** Also the order the channel list groups them in. */
export const ScenarioKindSchema = z.enum(["meeting", "panel", "debate", "immersion", "benchmark"]);
export type ScenarioKind = z.infer<typeof ScenarioKindSchema>;

export const TurnRulesSchema = z.object({
  maxTurns: z.number().int().positive().default(40),
  maxConsecutiveAiTurns: z.number().int().positive().default(3),
  fairnessWindow: z.number().int().positive().default(6),
});

export const ScenarioDefinitionSchema = z.object({
  id: z.string().min(1),
  kind: ScenarioKindSchema,
  title: LocalizedTextSchema,
  premise: LocalizedTextSchema,
  languages: z.array(LanguageSchema).min(1),
  /** participant: speaks and is prompted regularly; audience: speaks only after raising a hand; observer: never speaks. */
  userRole: z.enum(["participant", "audience", "observer"]),
  cast: z
    .array(PersonaDefinitionSchema)
    .min(2)
    .max(8)
    .superRefine((cast, ctx) => {
      const seen = new Set<string>();
      for (const p of cast) {
        if (seen.has(p.id))
          ctx.addIssue({ code: "custom", message: `duplicate persona id: ${p.id}` });
        seen.add(p.id);
      }
    }),
  rules: TurnRulesSchema.prefault({}),
  report: z.enum(["evaluation", "debate_summary", "glossary", "benchmark", "minutes"]),
  /** The user must set the agenda before the call starts (open meetings). */
  topicRequired: z.boolean().optional(),
});
export type ScenarioDefinition = z.infer<typeof ScenarioDefinitionSchema>;
