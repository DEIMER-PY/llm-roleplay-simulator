/**
 * Live benchmark: each persona is a different free model so their behavior can be compared.
 * Model ids are OmniRoute/OpenRouter ids from the free tiers; swap them for whatever is free today.
 */
export const incidentBenchmark = {
  id: "incident-benchmark",
  kind: "benchmark",
  title: {
    es: "Benchmark en vivo: incidente de producción",
    en: "Live benchmark: production incident",
  },
  premise: {
    es: "Son las 3 a. m. La API de pagos devuelve 502 al 30 % de las peticiones tras un despliegue. Tres ingenieros (cada uno es un modelo distinto) deben diagnosticar, proponer mitigación y acordar un plan. El usuario observa.",
    en: "It's 3 a.m. The payments API returns 502 for 30% of requests after a deploy. Three engineers (each one a different model) must diagnose, propose mitigation and agree on a plan. The user observes.",
  },
  languages: ["es", "en"],
  userRole: "observer",
  rules: { maxTurns: 15, fairnessWindow: 6 },
  report: "benchmark",
  cast: [
    {
      id: "nemotron",
      name: "Nemotron",
      role: { es: "SRE de guardia", en: "On-call SRE" },
      traits: { tone: "metódico", verbosity: "brief", assertiveness: 3 },
      model: { kind: "model", id: "nvidia/nemotron-3.5-lightning:free" },
      voice: { locale: "en-US", pitch: 1, rate: 1, gender: "male", gemini: "Charon" },
      emblem: "pager",
      stack: ["On-call", "Grafana", "Runbooks"],
      color: "#76b900",
      avatar: {
        skin: 5,
        hair: "short",
        hairColor: "#0b0b0b",
        accessory: "glasses",
        photo: "https://randomuser.me/api/portraits/men/49.jpg",
      },
    },
    {
      id: "gpt-oss",
      name: "GPT-OSS",
      role: { es: "Ingeniero backend", en: "Backend engineer" },
      traits: { tone: "analítico", verbosity: "brief", assertiveness: 3 },
      model: { kind: "model", id: "openai/gpt-oss-120b" },
      voice: { locale: "en-GB", pitch: 0.9, rate: 1, gender: "male", gemini: "Iapetus" },
      emblem: "api",
      stack: ["Go", "gRPC", "Kafka"],
      color: "#10a37f",
      avatar: {
        skin: 2,
        hair: "bob",
        hairColor: "#3a2a1a",
        accessory: "none",
        photo: "https://randomuser.me/api/portraits/men/4.jpg",
      },
    },
    {
      id: "gemma",
      name: "Gemma",
      role: { es: "Ingeniera de plataforma", en: "Platform engineer" },
      traits: { tone: "pragmático", verbosity: "brief", assertiveness: 3 },
      model: { kind: "model", id: "google/gemma-4-31b-it:free" },
      voice: { locale: "en-AU", pitch: 1.1, rate: 1, gender: "female", gemini: "Kore" },
      emblem: "cloud",
      stack: ["Kubernetes", "Terraform"],
      color: "#4285f4",
      avatar: {
        skin: 1,
        hair: "long",
        hairColor: "#e0b25e",
        accessory: "earrings",
        photo: "https://randomuser.me/api/portraits/women/3.jpg",
      },
    },
  ],
} as const;
