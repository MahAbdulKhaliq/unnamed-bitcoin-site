/** Module boundaries from docs/plan/ARCHITECTURE.md. */
module.exports = {
  forbidden: [
    {
      name: 'lib-is-leaf',
      comment: 'src/lib is shared and framework-free: it must not import modules or the pipeline.',
      severity: 'error',
      from: { path: '^src/lib/' },
      to: { path: '^(src/modules/|pipeline/)' },
    },
    {
      name: 'cross-module-only-via-public',
      comment: 'A module may import another module only through that module\'s public.ts.',
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/' },
      to: { path: '^src/modules/([^/]+)/', pathNot: ['^src/modules/$1/', '^src/modules/[^/]+/public\.ts$'] },
    },
    {
      name: 'pipeline-uses-manifests',
      comment: 'pipeline/ may reach modules only through the registry, manifests and build hooks.',
      severity: 'error',
      from: { path: '^pipeline/' },
      to: { path: '^src/modules/', pathNot: ['^src/modules/(registry|types)\.ts$', '^src/modules/[^/]+/(module|build)\.ts$'] },
    },
    {
      name: 'hooks-read-through-load',
      comment: 'Module code outside the page and its UI sees data only through ctx.load(), which cuts it to asOf: no data/ imports.',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/', pathNot: '^src/modules/[^/]+/(Page\.astro$|ui/|tests/)' },
      to: { path: '^data/' },
    },
    {
      name: 'hooks-use-no-node-core',
      comment: 'No file system or other Node core modules either, so a hook cannot read around ctx.load().',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/', pathNot: '^src/modules/[^/]+/(Page\.astro$|ui/|tests/)' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'no-private-data',
      comment: 'data/private/ holds licensed data for local use only (ChartInspect): nothing that builds or updates the site may import it. Unanchored, so it also matches the raw specifier when the gitignored file is absent (CI, a fresh clone).',
      severity: 'error',
      from: {},
      to: { path: '(^|/)data/private/' },
    },
    { name: 'not-to-unresolvable', comment: 'Every import must resolve, so a path rule cannot be dodged by a file that only exists on one machine.', severity: 'error', from: {}, to: { couldNotResolve: true } },
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
  },
};
