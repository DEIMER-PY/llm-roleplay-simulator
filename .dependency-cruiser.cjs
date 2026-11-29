/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "core-is-pure",
      comment: "core only depends on contracts (no IO, no frameworks, no node: builtins)",
      severity: "error",
      from: { path: "^packages/core/src" },
      to: { pathNot: "^packages/(core|contracts)/" },
    },
    {
      name: "contracts-is-leaf",
      severity: "error",
      from: { path: "^packages/contracts/src" },
      to: { path: "^packages/(?!contracts/)" },
    },
    {
      name: "llm-boundaries",
      comment: "llm adapters may only use core ports and contracts among workspace packages",
      severity: "error",
      from: { path: "^packages/llm/src" },
      to: { path: "^packages/(?!(llm|core|contracts)/)" },
    },
    {
      name: "scenarios-is-data",
      severity: "error",
      from: { path: "^packages/scenarios/src" },
      to: { path: "^packages/(?!(scenarios|contracts)/)" },
    },
    {
      name: "no-apps-imports",
      severity: "error",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    {
      name: "client-uses-server-types-only",
      comment: "the client may import the server's AppRouter type, never server code",
      severity: "error",
      from: { path: "^apps/client" },
      to: { path: "^apps/server", dependencyTypesNot: ["type-only"] },
    },
    {
      name: "client-not-core",
      comment: "domain logic runs on the server; the client only renders events",
      severity: "error",
      from: { path: "^apps/client" },
      to: { path: "^packages/(core|llm|scenarios)/" },
    },
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)test/|.test.ts$" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "default"] },
  },
};
