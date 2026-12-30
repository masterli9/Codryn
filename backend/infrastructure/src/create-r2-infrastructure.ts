import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { WorkspaceObserver,WorkspaceStore,R2ExecutionOptions,PrepareCommandApproval } from '@codryn/core';
import { mkdir, readFile, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  ApplyPatch, ContextAssembler, ControlledPermissionPolicy, GetChangeDiff, PermissionService,
  RecoverMutations, RecoverR2Run, RevertChanges, RunAgentLoop,
  ToolExecutionHarness, ToolRegistry, commandRunTool, filePatchTool, ReferenceVerificationPolicy,
  fileReadTool, textSearchTool, type ChangeSetStore, type Clock,
  type EventStore, type IdGenerator, type ModelAdapter, type PermissionResponder, type ToolCallRecord, type CommandResult, type CommandRunner, type CommandOutput, type CommandOwnership, type ChangeActor
} from '@codryn/core';
import type { R2RunResult, RunAgentRequest } from '@codryn/shared';
import { patchInputSchema } from '@codryn/shared';
import type { FakeScenario } from './model/scripted-model-adapter.js';
import { ProjectFilesystem, ProjectFilesystemFailure } from './filesystem/project-filesystem.js';
import { ContextPathPolicy } from './filesystem/context-path-policy.js';
import { FileWorkspaceObserver } from './filesystem/workspace-observer.js';
import { ContentBlobStore } from './filesystem/content-blob-store.js';
import { WindowsGuardedWriter } from './filesystem/windows-guarded-writer.js';
import { ProjectGitState } from './git/project-git-state.js';
import { JsonlDiagnosticLogger } from './logging/jsonl-diagnostic-logger.js';
import { R2CommandRunner } from './process/r2-command-runner.js';
import { VerifyingCommandExecutor } from './process/verifying-command-executor.js';
import type { VerifyingCommandExecutorDependencies } from './process/verifying-command-executor.js';
import { assessCurrentProjectChecks, currentCheckInputs } from './typescript/current-project-checks.js';
import { ResourceLocks, typescriptQueryTool } from '@codryn/core';
import { freshTypeScriptQuery } from './typescript/fresh-typescript-query.js';
import type { TypeScriptQueryRunner } from './typescript/typescript-query-client.js';
import { ScriptedModelAdapter } from './model/scripted-model-adapter.js';
import { changeVerifyReturnScenario } from './model/change-verify-return-scenario.js';
import { openR0Database } from './persistence/open-database.js';
import { runMigrations } from './persistence/run-migrations.js';
import { SqliteAgentRunStore } from './persistence/sqlite-agent-run-store.js';
import { SqliteChangeSetStore } from './persistence/sqlite-change-set-store.js';
import { SqliteEventStore } from './persistence/sqlite-event-store.js';
import { SqliteMutationJournal } from './persistence/sqlite-mutation-journal.js';
import { SqlitePermissionStore } from './persistence/sqlite-permission-store.js';
import { SqliteProjectBaselineStore } from './persistence/sqlite-project-baseline-store.js';
import { SqliteToolCallStore } from './persistence/sqlite-tool-call-store.js';
import { SqliteVerificationStore } from './persistence/sqlite-verification-store.js';
import { SqliteWorkspaceStore } from './persistence/sqlite-workspace-store.js';
import { SystemClock } from './system/system-clock.js';
import { UuidGenerator } from './system/uuid-generator.js';
import { StreamRedactor } from './logging/stream-redactor.js';
import { ModelTurnFreshness } from './context/model-turn-freshness.js';
import { workspaceAccess,workspaceKey } from './filesystem/workspace-access.js';
const resourceLocks = new ResourceLocks();

export interface R2Infrastructure {
  readonly projectId: string;
  readCalls(): number;
  readonly agentLoop: { executeR2(input: RunAgentRequest, signal: AbortSignal): Promise<R2RunResult> };
  readonly changes: {
    readonly diff: GetChangeDiff;
    readonly revert: Pick<RevertChanges,'execute'>;
    readonly changeSets: ChangeSetStore;
  };
  readonly permissions: PermissionService;
  readonly recover: RecoverR2Run;
  readonly eventStore: EventStore;
  close(): void;
}

function digest(input: unknown): string {
  return createHash('sha256').update(JSON.stringify(input), 'utf8').digest('hex');
}

function auditEvent(ids: IdGenerator, clock: Clock, runId: string, requestId: string, callId: string) {
  return {
    eventId: ids.next(),
    eventType: 'tool_call.started',
    eventVersion: 1 as const,
    correlationId: requestId,
    occurredAt: clock.now(),
    source: 'core' as const,
    sessionId: runId,
    payload: { callId, toolId: 'change.revert', toolVersion: 1 }
  };
}

export async function createR2Infrastructure(options: {
  readonly workspaceObserver?: WorkspaceObserver;
  readonly initializationSignal?: AbortSignal;
  readonly workspaceStore?: WorkspaceStore;
  readonly filesystemEffect?: <T>(effect:()=>Promise<T>)=>Promise<T>;
  readonly database?: DatabaseSync;
  readonly onRunCreated?: (runId: string) => Promise<void>;
  readonly prepareContext?: R2ExecutionOptions['prepareContext'];
  readonly prepareModelTurn?: R2ExecutionOptions['prepareModelTurn'];
  readonly priorConversation?: R2ExecutionOptions['priorConversation'];
  readonly projectChecks?: R2ExecutionOptions['projectChecks'];
  readonly classifyCheck?: NonNullable<VerifyingCommandExecutorDependencies['classify']>;
  readonly typescriptQueries?: TypeScriptQueryRunner;
  readonly allowReadOnlyCompletion?: boolean;
  readonly onModelEvent?: R2ExecutionOptions['onModelEvent'];
  readonly onModelTurnCompleted?: R2ExecutionOptions['onModelTurnCompleted'];
  readonly questions?: R2ExecutionOptions['questions'];
  readonly workflow?: R2ExecutionOptions['workflow'];
  readonly safeToolInput?: (input:unknown)=>boolean;
  readonly prepareCommandApproval?: PrepareCommandApproval;
  readonly commandHooks?: { owned(actor:ChangeActor,evidence:CommandOwnership):Promise<void>;output(actor:ChangeActor,output:CommandOutput):void;result(actor:ChangeActor,result:CommandResult):Promise<CommandResult> };
  readonly safeModelText?: (text:string)=>string;
    readonly userDataPath: string;
    readonly projectRoot: string;
  readonly scenario?: FakeScenario | 'change-verify-return';
  readonly model?: ModelAdapter;
  readonly trustedVerificationExecutable?: string;
  readonly permissionResponder?: PermissionResponder;
  readonly onRead?: (path: string, readCount: number) => Promise<void>;
  readonly onPatch?: (path: string) => Promise<void>;
  readonly onCommandResult?: (result: CommandResult) => Promise<void>;
  readonly clock?: Clock;
  readonly ids?: IdGenerator;
}): Promise<R2Infrastructure> {
  const initializationSignal = options.initializationSignal ?? new AbortController().signal;
  initializationSignal.throwIfAborted();
  const userDataPath = resolve(options.userDataPath);
  const projectRoot = resolve(options.projectRoot);
  await mkdir(userDataPath, { recursive: true });
  initializationSignal.throwIfAborted();
  const database = options.database ?? openR0Database(join(userDataPath, 'codryn.sqlite'));
  let closed = false;
  let diskObserver: FileWorkspaceObserver | null = null;
  try {
    const clock = options.clock ?? new SystemClock();
    const ids = options.ids ?? new UuidGenerator();
    const scenario = options.model === undefined && options.scenario === 'change-verify-return'
      ? (() => {
        const bytesPromise = readFile(join(projectRoot, 'sum.mjs'));
        return bytesPromise.then((bytes) => changeVerifyReturnScenario({ expectedHash: createHash('sha256').update(bytes).digest('hex'), originalContent: bytes.toString('utf8'), projectRoot }));
      })()
      : options.scenario;
    if (options.model === undefined && scenario === undefined) throw new Error('R2_MODEL_NOT_CONFIGURED');
    if (options.database === undefined) runMigrations(database, clock.now());
    const workspaces = options.workspaceStore ?? new SqliteWorkspaceStore(database);
    const canonicalRoot = await realpath(projectRoot);
    initializationSignal.throwIfAborted();
    const projectId = new SqliteWorkspaceStore(database).open(process.platform === 'win32' ? canonicalRoot.toLowerCase() : canonicalRoot, ids.next());
    const contextPolicy = await ContextPathPolicy.fromProjectRoot(projectRoot, options.prepareContext !== undefined);
    initializationSignal.throwIfAborted();
    const filesystem = new ProjectFilesystem(projectRoot, { contextPolicy });
    let readCalls = 0;
    const git = new ProjectGitState(projectRoot);
    diskObserver = options.workspaceObserver ? null : new FileWorkspaceObserver(projectRoot, { git, contextPolicy });
    const observer = options.workspaceObserver ?? {inspect:(signal:AbortSignal)=>workspaceAccess.observe(canonicalRoot,signal,()=>{
      if(!diskObserver)throw new Error('R3_INTERNAL');
      return diskObserver.inspect(signal);
    })};
    if (!options.prepareContext) {
      const observation = await observer.inspect(initializationSignal);
      initializationSignal.throwIfAborted();
      await workspaces.observe(projectId, observation);
      initializationSignal.throwIfAborted();
    }
    const eventStore = new SqliteEventStore(database);
    const toolCalls = new SqliteToolCallStore(database, { clock, ids });
    const agentRuns = new SqliteAgentRunStore(database);
    const changeSets = new SqliteChangeSetStore(database, clock, ids);
    const journal = new SqliteMutationJournal(database, clock, ids);
    const blobs = new ContentBlobStore(userDataPath);
    const baseline = new SqliteProjectBaselineStore(database);
    const diskWriter = new WindowsGuardedWriter(projectRoot);
    const guardedWriter = {
      open: async (path: string, expectedHash: string, signal: AbortSignal) => {
        const release=await resourceLocks.acquire(`file:${workspaceKey(resolve(canonicalRoot,path))}`,signal);
        try{
          await contextPolicy.refresh();
          if (!contextPolicy.decide(path, 'explicit_file', { kind: 'file' }).allowed) throw new Error('R2_PATH_SENSITIVE');
          if(await git.hasConflict(path,signal))throw new Error('R2_GIT_CONFLICT');
          const guard=await diskWriter.open(path,expectedHash,signal);
          return {bytes:guard.bytes,publish:(bytes:Uint8Array)=>guard.publish(bytes),close:async()=>{
            try{await guard.close();}finally{release();}
          }};
        }catch(error){release();throw error;}
      }
    };
    const fileHashes = {
      readHash: async (path: string, signal: AbortSignal): Promise<string | null> => {
        try { return (await filesystem.readFile({ path }, signal)).contentHash; } catch (error) {
          if ((error instanceof ProjectFilesystemFailure && error.code === 'R1_FILE_NOT_FOUND')
            || (error as NodeJS.ErrnoException).code === 'ENOENT') return null;
          throw error;
        }
      }
    };
    const commandRunner = new R2CommandRunner(projectRoot);
    const commandHooks = options.commandHooks;
    const verifications = new SqliteVerificationStore(database);
    const verifyingCommand = new VerifyingCommandExecutor({
      runner: commandRunner,
      observer,
      workspaces,
      verifications,
      ids,
      clock,
      ...(commandHooks === undefined ? {} : {
        runnerForActor: (actor:ChangeActor):CommandRunner => ({run:async(spec,signal,onOutput)=>{
          const runner=new R2CommandRunner(projectRoot,{onOwned:evidence=>commandHooks.owned(actor,evidence)});
          const result=await runner.run(spec,signal,onOutput);
          return await commandHooks.result(actor,result);
        }}),
        onOutput:commandHooks.output
      }),
      coverageFor: (_command,relevant) => relevant ? {profileId:'r2-sum-v1',coveredPaths:['sum.mjs']} : undefined,
      ...(options.classifyCheck ? { classify: options.classifyCheck } : {}),
      isRelevant: async (command, snapshot) => {
        if (command.executable !== (options.trustedVerificationExecutable ?? process.execPath) || resolve(command.cwd) !== projectRoot
          || command.args.length !== 2 || command.args[0] !== '--test' || command.args[1] !== 'sum.test.mjs') return false;
        // Both the assertion file and its known input must participate in the same complete snapshot.
        const manifest = ['sum.test.mjs', 'sum.mjs'] as const;
        if (!snapshot.complete || !manifest.every((path) => snapshot.observedPaths?.includes(path) && contextPolicy.allowed(path))) return false;
        try {
          // Backend-owned reference fixture profile: the model cannot nominate a check or rewrite its assertions.
          const test = await readFile(join(projectRoot, 'sum.test.mjs'), 'utf8');
          return createHash('sha256').update(test.replaceAll('\r\n', '\n')).digest('hex') === '66c51424f33087ac403d414fe1ef35b5ac8e4e976ed674687fcd85fafc7384d8';
        } catch { return false; }
      },
      ...(options.onCommandResult === undefined ? {} : { onResult: options.onCommandResult })
    });
    const registry = new ToolRegistry([
      fileReadTool(async (input, signal) => {
        readCalls += 1;
        const result = await filesystem.readFile(input, signal);
        if (options.onRead !== undefined) await options.onRead(input.path, readCalls);
        return result;
      }),
      textSearchTool(async (input, signal) => { readCalls += 1; return filesystem.searchText(input, signal); }),
      filePatchTool({ execute: async (input, actor, signal) => {
        const parsed = patchInputSchema.safeParse(input);
        if (!parsed.success) return { status: 'rejected', code: 'R2_PATCH_INPUT_INVALID' };
        const { path } = parsed.data;
        const setId = await changeSets.open(actor.projectId, actor.runId);
        const apply = () => new ApplyPatch({
          writer: guardedWriter, blobs, journal, ids, setId,
          nextSequence: () => changeSets.reserveSequence(setId),
          hash: (bytes) => createHash('sha256').update(bytes).digest('hex')
        }).execute(parsed.data, actor, signal);
        const result = await (options.filesystemEffect ? options.filesystemEffect(apply)
          : workspaceAccess.mutate(canonicalRoot,signal,apply));
        if(result.status==='rejected'&&result.code==='R2_PATCH_STALE')await eventStore.append({
          eventId:ids.next(),eventType:'change.mutation_stale',eventVersion:1,correlationId:actor.callId,occurredAt:clock.now(),source:'core',
          sessionId:actor.runId,payload:{path,errorCode:result.code,revision:(await workspaces.current(actor.projectId)).revision}
        });
        if (result.status === 'applied' && options.onPatch !== undefined) await options.onPatch(result.entry.path);
        return result;
      } }),
      commandRunTool(verifyingCommand, options.prepareCommandApproval),
      ...(options.typescriptQueries ? [typescriptQueryTool(freshTypeScriptQuery(canonicalRoot, options.typescriptQueries,
        async signal => workspaces.observe(projectId, await observer.inspect(signal))))] : [])
    ]);
    const permissionStore = new SqlitePermissionStore(database, clock, ids);
    const permissions = new PermissionService({ store: permissionStore, calls: toolCalls, ids, clock, digest });
    const toolExecutionHarness = new ToolExecutionHarness({
      registry,
      permissionPolicy: new ControlledPermissionPolicy(),
      toolCallStore: toolCalls,
      clock,
      ids,
      permissionService: permissions,
      ...(options.safeToolInput === undefined ? {} : { safeToolInput: options.safeToolInput }),
      ...(options.permissionResponder === undefined ? {} : { permissionResponder: options.permissionResponder })
    });
    const observeContext = async (signal: AbortSignal) => workspaces.observe(projectId, await observer.inspect(signal));
    const freshness = new ModelTurnFreshness(canonicalRoot, contextPolicy, observeContext);
    const contextHarness: Pick<ToolExecutionHarness, 'execute'> = {
      execute: async (...args) => {
        const [call,,signal] = args;
        const before = call.toolId === 'text.search' ? await observeContext(signal) : null;
        const result = await toolExecutionHarness.execute(...args);
        if (before) freshness.recordSearch(call.callId,before,await observeContext(signal));
        return result;
      }
    };
    const logger = new JsonlDiagnosticLogger({ directory: join(userDataPath, 'logs'), redactionPolicy: { sensitiveRoots: [userDataPath, projectRoot] } });
    const loop = new RunAgentLoop({
      contextAssembler: new ContextAssembler(filesystem),
      model: options.model ?? new ScriptedModelAdapter(await scenario as FakeScenario),
      registry,
      toolExecutionHarness: contextHarness,
      agentRunStore: agentRuns,
      eventStore,
      clock,
      ids,
      logger,
      safeModelText:options.safeModelText??(text=>{const redactor=new StreamRedactor({secrets:[]});return redactor.push('model',text)+redactor.finish('model');})
    });
    const revertOperation = new RevertChanges({
        projectId,
        writer: guardedWriter,
        blobs,
        journal,
        ids,
        hash: (bytes) => createHash('sha256').update(bytes).digest('hex'),
        files: fileHashes,
        changeSets,
        createAuditCall: async ({ callId, runId, projectId: actorProjectId, requestId }) => {
          const call: ToolCallRecord = {
            callId,
            runId,
            projectId: actorProjectId,
            toolId: 'change.revert',
            toolVersion: 1,
            state: 'running',
            arguments: { operation: 'revert' },
            createdAt: clock.now(),
            updatedAt: clock.now()
          };
          await toolCalls.createWithInitialEvent(call, auditEvent(ids, clock, runId, requestId, callId));
        },
        finishAuditCall:async({callId,runId,requestId,status,errorCode})=>{const now=clock.now(),to=status==='applied'?'succeeded':'failed',failure=errorCode===undefined?{}:{errorCode};await toolCalls.transitionWithEvent({callId,from:'running',to,updatedAt:now,safeResult:{status,...failure},...failure,event:{...auditEvent(ids,clock,runId,requestId,callId),eventType:`tool_call.${to}`,payload:{callId,toolId:'change.revert',status,...failure}}});}
      });
    const changes = {
      diff: new GetChangeDiff({ journal, blobs, files: fileHashes }),
      revert: {execute:(input:Parameters<RevertChanges['execute']>[0],signal:AbortSignal)=>
        workspaceAccess.mutate(canonicalRoot,signal,()=>revertOperation.execute(input,signal))},
      changeSets
    };
    const recover = new RecoverR2Run({
      projectId,
      mutations: new RecoverMutations({ journal, files: fileHashes }),
      permissions,
      toolCalls
    });
    const agentLoop: R2Infrastructure['agentLoop'] = {
      executeR2: async (request, signal) => {
        let runSetId: string | null = options.questions?.resume?.changeSetId ?? null;
        let runId: string | null = options.questions?.resume?.runId ?? null;
        const prepareContext = options.prepareContext;
        const result = await loop.executeR2(request, signal, {
          prepareModelTurn: async (request, signal) => {
            const current = await freshness.refresh(request, signal);
            return options.prepareModelTurn ? options.prepareModelTurn(current, signal) : current;
          },
          ...(options.questions ? { questions: options.questions } : {}),
          ...(options.workflow ? { workflow: options.workflow } : {}),
          ...(options.onRunCreated === undefined ? {} : { onRunCreated: options.onRunCreated }),
          ...(prepareContext === undefined ? {} : { prepareContext: async (runId,signal,step) => {
            freshness.initializePolicy(await contextPolicy.refresh());
            return prepareContext(runId,signal,step);
          } }),
          ...(options.priorConversation === undefined ? {} : { priorConversation: options.priorConversation }),
          ...(options.projectChecks === undefined ? {} : { projectChecks: options.projectChecks }),
          ...(options.allowReadOnlyCompletion === undefined ? {} : { allowReadOnlyCompletion: options.allowReadOnlyCompletion }),
          ...(options.onModelEvent === undefined ? {} : { onModelEvent: options.onModelEvent }),
          ...(options.onModelTurnCompleted === undefined ? {} : { onModelTurnCompleted: options.onModelTurnCompleted }),
          projectId,
          changeSetId: null,
          recoveryRequired: async () => (await journal.pending(projectId)).length > 0,
          openChangeSet: async (openedRunId) => {
            const createdSetId = await changeSets.open(projectId, openedRunId);
            runSetId = createdSetId;
            runId = openedRunId;
            await baseline.saveOnce(createdSetId, await git.inspect(signal));
            return createdSetId;
          },
          completion: async () => {
            const setId = runSetId;
            const entries = setId === null ? [] : await journal.entries(setId);
            const pending = await journal.pending(projectId);
            const snapshot = await workspaces.observe(projectId, await observer.inspect(signal));
            if (runId && options.projectChecks?.level !== undefined && options.projectChecks.level !== 'unsupported') {
              const currentDiff = setId === null ? [] : await changes.diff.execute(setId, signal);
              const changedPaths = currentDiff.filter(file => file.status !== 'reverted').map(file => file.path);
              const assessment = assessCurrentProjectChecks(verifications, runId, changedPaths, snapshot, await currentCheckInputs(verifications, projectId, snapshot));
              const recordId = assessment.records.find(item => item.profileId === 'r4-ts-v1')?.record.id ?? null;
              return { changed: entries.some(entry => entry.kind === 'patch'),
                verification: { status: assessment.status === 'partially_verified' ? 'unverified' : assessment.status, recordId, reason: assessment.reason },
                recoveryRequired: pending.length > 0, pending: pending.length > 0 };
            }
            const record = runId === null ? null : await verifications.current(runId, snapshot);
            let verification = record === null
              ? { status: 'unverified' as const, recordId: null, reason: 'No persisted verification record exists.' }
              : { status: record.stale ? 'stale' as const : record.result === 'passed' ? 'verified' as const : 'unverified' as const, recordId: record.id, reason: record.reason };
            if(record!==null&&verification.status==='verified') {
              const currentDiff=setId===null?[]:await changes.diff.execute(setId,signal);
              const changedPaths=currentDiff.filter(file=>file.status!=='reverted').map(file=>file.path);
              const coverage=database.prepare('SELECT covered_paths_json FROM desktop_verification_coverage WHERE record_id=?').get(record.id);
              const persisted:unknown=coverage?JSON.parse(String(coverage.covered_paths_json)):[];
              const assessment=new ReferenceVerificationPolicy().assess({changedPaths,observedPaths:snapshot.observedPaths??[],complete:snapshot.complete,manifestValid:Array.isArray(persisted)&&persisted.includes('sum.mjs'),commandTrusted:true});
              if(assessment.uncoveredPaths.length||changedPaths.length===0)verification={status:'unverified',recordId:record.id,reason:'Referenční kontrola nepokrývá všechny aktuální změny.'};
            }
            return { changed: entries.some((entry) => entry.kind === 'patch'), verification, recoveryRequired: pending.length > 0, pending: pending.length > 0 };
          }
        });
        if (runSetId !== null) {
          try { await changeSets.seal(runSetId); } catch { /* Recovery/conflict state remains authoritative. */ }
        }
        return result;
      }
    };
    initializationSignal.throwIfAborted();
    return {
      projectId,
      readCalls: () => readCalls,
      agentLoop,
      changes,
      permissions,
      recover,
      eventStore,
      close() { if (!closed) { closed = true; diskObserver?.close(); if (options.database === undefined) database.close(); } }
    };
  } catch (error) {
    diskObserver?.close();
    if (options.database === undefined) database.close();
    initializationSignal.throwIfAborted();
    throw error;
  }
}
