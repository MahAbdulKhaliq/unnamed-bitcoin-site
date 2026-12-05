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
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
  },
};
