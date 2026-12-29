import { defineConfig } from 'vitest/config';

const allTests = [
  'shared/test/**/*.test.ts',
  'backend/**/test/**/*.test.ts',
  'tests/**/*.test.ts',
  'apps/**/test/**/*.test.ts', 'apps/**/test/**/*.test.tsx'
];

const hostIntegrationTests = [
  'backend/infrastructure/test/model-turn-context.test.ts',
  'backend/infrastructure/test/native-independent-writes.test.ts',
  'backend/infrastructure/test/database-coordination.test.ts',
  'backend/infrastructure/test/question-runtime.test.ts',
  'backend/infrastructure/test/builtin-workflows.test.ts',
  'backend/infrastructure/test/git-branch-permission.test.ts',
  'backend/infrastructure/test/git-workflow.test.ts',
  'backend/infrastructure/test/git-resource-coordinator.test.ts',
  'backend/infrastructure/test/git-agent-run-coordinator.test.ts',
  'backend/infrastructure/test/sqlite-git-operation-audit.test.ts',
  'backend/infrastructure/test/windows-git-mutation-executor.test.ts',
  'backend/infrastructure/test/windows-git-locks.test.ts',
  'backend/infrastructure/test/git-lock-evidence.test.ts',
  'backend/infrastructure/test/r4-worker-create-before-prepared.test.ts',
  'backend/infrastructure/test/r3-runtime-flow.test.ts',
  'backend/infrastructure/test/r4-ts-workflow.test.ts',
  'backend/infrastructure/test/r3-command-stream.test.ts',
  'apps/desktop/test/r3-secret-probe.test.ts',
  // Four real webpack compilers have a measurable cold-start cost; use the
  // existing serialized integration budget rather than the 15 s unit budget.
  'apps/desktop/test/webpack-compiler-identity.test.ts',
  // Real ACL subprocesses belong with the serialized Windows integration tests.
  'backend/infrastructure/test/r3-secret-store.test.ts',
  'backend/infrastructure/test/r3-run-manager.test.ts',
  'apps/cli/test/index.test.ts',
  'backend/infrastructure/test/composition.test.ts',
  'backend/infrastructure/test/git-probe.test.ts',
  'backend/infrastructure/test/process-runner.test.ts',
  'backend/infrastructure/test/project-git-state.test.ts',
  'backend/infrastructure/test/r2-process-probe.test.ts',
  'backend/infrastructure/test/r2-command-runner.test.ts',
  'backend/infrastructure/test/r2-model-injection.test.ts',
  'apps/cli/test/change-verify-return.test.ts',
  'backend/infrastructure/test/r2-recovery.test.ts',
  'tests/packaged/r0-smoke.test.ts',
  'tests/packaged/r2-smoke.test.ts'
];

const writeProbeTests = [
  'backend/infrastructure/test/windows-write-probe.test.ts'
];

const guardedWriterTests = [
  'backend/infrastructure/test/guarded-writer.test.ts'
];

const commonTestOptions = {
  environment: 'node' as const,
  coverage: { enabled: false },
  testTimeout: 15_000,
  hookTimeout: 15_000
};

const hostIntegrationTestOptions = {
  ...commonTestOptions,
  testTimeout: 60_000,
  hookTimeout: 60_000
};

export default defineConfig({
  test: {
    projects: [
      {test:{name:'desktop-e2e',...hostIntegrationTestOptions,maxWorkers:1,include:process.env.CODRYN_DESKTOP_E2E==='1'?['tests/desktop/**/*.test.ts']:[],fileParallelism:false}},
      {
        test: {
          name: 'write-probe',
          ...hostIntegrationTestOptions,
          maxWorkers: 1,
          sequence: { groupOrder: 1 },
          include: writeProbeTests,
          fileParallelism: false
        }
      },
      {
        test: {
          name: 'guarded-writer',
          ...hostIntegrationTestOptions,
          maxWorkers: 1,
          sequence: { groupOrder: 2 },
          include: guardedWriterTests,
          fileParallelism: false
        }
      },
      {
        test: {
          name: 'host-integration',
          ...hostIntegrationTestOptions,
          maxWorkers: 1,
          sequence: { groupOrder: 3 },
          include: hostIntegrationTests,
          fileParallelism: false
        }
      },
      {
        test: {
          name: 'parallel',
          ...commonTestOptions,
          sequence: { groupOrder: 4 },
          include: allTests,
          exclude: [...hostIntegrationTests, ...writeProbeTests, ...guardedWriterTests,'tests/desktop/**/*.test.ts','tests/support/fixtures/r5-price-card/**']
        }
      }
    ]
  }
});
