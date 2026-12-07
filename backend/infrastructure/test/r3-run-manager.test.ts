import { randomUUID } from 'node:crypto';
import { mkdtemp,rm,realpath,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect,it,vi } from 'vitest';
import { DesktopRunManager } from '@codryn/core';
import { SqliteChatStore } from '../src/persistence/sqlite-chat-store.js';
import { SqliteDesktopRequestStore } from '../src/persistence/sqlite-desktop-request-store.js';
import { createR3Infrastructure } from '../src/create-r3-infrastructure.js';
import { createR2Infrastructure } from '../src/create-r2-infrastructure.js';
import type { DesktopRuntimeFactory,ModelAdapter } from '@codryn/core';
import { DatabaseSync } from 'node:sqlite';
import { GitResourceCoordinator } from '../src/git/git-resource-coordinator.js';
import { uuidSchema } from '@codryn/shared';
import type { R3SubmitInput,Uuid } from '@codryn/shared';
const descriptor={adapterId:'scripted-fake',modelId:'r3-demo-reference',capabilities:{streaming:'supported',toolCalling:'supported',structuredOutput:'unsupported',imageInput:'unsupported',usageMetadata:'unknown',contextLimit:'unknown',compaction:'unsupported'}} as const;
for(const changed of [false,true])it(`preserves concurrent request ${changed?'mismatch':'idempotency'} when the active run appears during project lookup`,async()=>{
  const root=await mkdtemp(join(tmpdir(),'codryn-r3-concurrent-')),project=join(root,'project');
  const {mkdir}=await import('node:fs/promises');await mkdir(project);
  const host=await createR3Infrastructure({userDataPath:join(root,'profile'),runtimeFactory:()=>async()=>{throw new Error('unused');}});
  const clock={now:()=>new Date().toISOString()},resources=host.resources;
  // Exercise the manager's optional-operationLease contract using real request persistence.
  const manager=new DesktopRunManager({requests:new SqliteDesktopRequestStore(resources.database,clock,resources.ids),chats:new SqliteChatStore(resources.database,clock,resources.ids),projections:resources.projections,projects:host.projects,providerAccess:resources.providerAccess,createRun:async({signal})=>({execute:()=>new Promise((_resolve,reject)=>{if(signal.aborted)reject(new Error('stopped'));else signal.addEventListener('abort',()=>reject(new Error('stopped')),{once:true});}),close:()=>undefined})});
  let releaseFirst:()=>void=()=>undefined,releaseSecond:()=>void=()=>undefined,enteredFirst:()=>void=()=>undefined,enteredSecond:()=>void=()=>undefined;
  const firstReady=new Promise<void>(done=>{enteredFirst=done;}),secondReady=new Promise<void>(done=>{enteredSecond=done;}),firstBarrier=new Promise<void>(done=>{releaseFirst=done;}),secondBarrier=new Promise<void>(done=>{releaseSecond=done;});
  let restore:()=>void=()=>undefined;
  try{
    const p=await host.projects.open(project,AbortSignal.timeout(10000)),chat=await host.chats.create(p.id,'Concurrent'),input:R3SubmitInput={requestId:randomUUID(),chatId:chat.id,task:'Explain',maxSteps:16,mode:'demo'},original=host.projects.get.bind(host.projects);
    const spy=vi.spyOn(host.projects,'get').mockImplementationOnce(async(...args)=>{enteredFirst();await firstBarrier;return original(...args);}).mockImplementationOnce(async(...args)=>{enteredSecond();await secondBarrier;return original(...args);});restore=()=>spy.mockRestore();
    const first=manager.submit(input);await firstReady;
    const second=manager.submit({...input,...(changed?{task:'Different content'}:{})});
    // Attach rejection handling before releasing either barrier.
    const result=second.then(value=>({value,error:null}),error=>({value:null,error:error instanceof Error?error.message:String(error)}));
    await secondReady;releaseFirst();const accepted=await first;releaseSecond();const duplicate=await result;
    if(changed)expect(duplicate.error).toBe('R3_REQUEST_MISMATCH');else expect(duplicate.value).toEqual({...accepted,duplicate:true});
    expect(resources.database.prepare('SELECT count(*) AS n FROM desktop_jobs').get()?.n).toBe(1);
  }finally{releaseFirst();releaseSecond();restore();await manager.shutdown(AbortSignal.timeout(10000));await host.shutdown(AbortSignal.timeout(10000));host.close();await rm(root,{recursive:true,force:true});}
});
it('deduplicates active requests, isolates projects on one DB and completes read-only without verified',async()=>{
  const root=await mkdtemp(join(tmpdir(),'codryn-r3-manager-')),profile=join(root,'profile'),project=join(root,'project'),other=join(root,'other');
  const {mkdir}=await import('node:fs/promises');await mkdir(project);await mkdir(other);await writeFile(join(project,'README.md'),'ordinary folder');
  let release:()=>void=()=>undefined;const barrier=new Promise<void>(resolve=>{release=resolve;});let modelCalls=0,shared:DatabaseSync|undefined;let rejectPreflight=false;
  const factory=(resources:Parameters<Parameters<typeof createR3Infrastructure>[0]['runtimeFactory']>[0]):DesktopRuntimeFactory=>async input=>{
    shared=resources.database;const model:ModelAdapter={descriptor,async *stream(){modelCalls++;await barrier;yield {type:'text_delta',text:'Read-only answer'};yield {type:'completed'};}};
    const runtime=await createR2Infrastructure({userDataPath:profile,projectRoot:await resources.projects.root(input.projectId),database:resources.database,model,allowReadOnlyCompletion:true,onRunCreated:input.onRunCreated});
    return {execute:()=>runtime.agentLoop.executeR2({requestId:input.request.requestId,projectRoot:project,task:input.request.task,maxSteps:input.request.maxSteps,contextReferences:[]},input.signal),close:()=>runtime.close()};
  };
  const host=await createR3Infrastructure({userDataPath:profile,runtimeFactory:factory,preflight:async()=>{if(rejectPreflight)throw new Error('R3_INPUT_INVALID');}});
  try{
    const p=await host.projects.open(project,new AbortController().signal),alias=await host.projects.open(await realpath(project),new AbortController().signal);expect(alias.id).toBe(p.id);
    const chat=await host.chats.create(p.id,'Chat');const input:R3SubmitInput={requestId:randomUUID(),chatId:chat.id,task:'Explain',maxSteps:16,mode:'demo'};
    expect(host.manager.activeTarget()).toBeNull();const accepted=await host.manager.submit(input);expect(host.manager.activeTarget()).toEqual({projectId:p.id,chatId:chat.id,jobId:accepted.jobId});expect(await host.manager.submit(input)).toEqual({...accepted,duplicate:true});
    rejectPreflight=true;await expect(host.manager.submit({...input,requestId:randomUUID()})).rejects.toThrow('R3_PROJECT_BUSY');rejectPreflight=false;
    await expect(host.manager.submit({...input,task:'Changed'})).rejects.toThrow('R3_REQUEST_MISMATCH');
    const p2=await host.projects.open(other,new AbortController().signal),chat2=await host.chats.create(p2.id,'Chat');const second=await host.manager.submit({...input,requestId:randomUUID(),chatId:chat2.id});
    release();expect((await host.manager.wait(accepted.jobId)).result).toMatchObject({status:'completed',verification:{status:'unverified',reason:'R3_READ_ONLY_RESULT'}});
    expect((await host.manager.wait(second.jobId)).result?.status).toBe('completed');expect(host.manager.activeTarget()).toBeNull();expect(shared?.isOpen).toBe(true);expect(modelCalls).toBe(2);
    expect(shared?.prepare('SELECT count(*) AS n FROM agent_runs').get()?.n).toBe(2);
  }finally{release();await host.manager.shutdown(new AbortController().signal);host.close();await rm(root,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
});
for (const code of ['R3_SECRET_UNAVAILABLE', 'synthetic-factory-secret']) it(`persists a safe factory failure for ${code} and releases the project`, async () => {
  const root = await mkdtemp(join(tmpdir(), 'codryn-r3-factory-')), profile = join(root, 'profile'), project = join(root, 'project');
  const { mkdir } = await import('node:fs/promises'); await mkdir(project);
  const runtimeFactory = () => async () => { throw new Error(code); };
  let host = await createR3Infrastructure({ userDataPath: profile, runtimeFactory });
  try {
    const p = await host.projects.open(project, AbortSignal.timeout(10000)), chat = await host.chats.create(p.id, 'Factory failure');
    const input: R3SubmitInput = { requestId: randomUUID(), chatId: chat.id, task: 'Explain', maxSteps: 16, mode: 'demo' };
    const accepted = await host.manager.submit(input), expected = code === 'R3_SECRET_UNAVAILABLE' ? code : 'R3_INTERNAL';
    const result = await host.manager.wait(accepted.jobId);
    expect(result).toMatchObject({ state: 'interrupted', phase: 'failed', result: null, failure: { code: expected } });
    expect(result.failure?.message).toBeTruthy();
    expect(JSON.stringify(await host.snapshot(chat.id))).not.toContain('synthetic-factory-secret');
    expect(host.manager.active(p.id)).toBeNull();
    const second = await host.manager.submit({ ...input, requestId: randomUUID() });
    expect((await host.manager.wait(second.jobId)).failure?.code).toBe(expected);
    await host.shutdown(AbortSignal.timeout(10000)); host.close();
    host = await createR3Infrastructure({ userDataPath: profile, runtimeFactory });
    expect((await host.snapshot(chat.id)).run).toMatchObject({ phase: 'failed', failure: { code: expected } });
    expect(host.resources.database.prepare('SELECT count(*) AS n FROM agent_runs').get()?.n).toBe(0);
  } finally { await host.shutdown(AbortSignal.timeout(10000)); host.close(); await rm(root, { recursive: true, force: true }); }
});

it('distinguishes cancellation during factory startup from failure', async () => {
  const root = await mkdtemp(join(tmpdir(), 'codryn-r3-factory-stop-')), project = join(root, 'project');
  const { mkdir } = await import('node:fs/promises'); await mkdir(project);
  let ready: () => void = () => undefined;
  const started = new Promise<void>(resolve => { ready = resolve; });
  const host = await createR3Infrastructure({ userDataPath: join(root, 'profile'), runtimeFactory: () => async input => {
    ready();
    return new Promise((_resolve, reject) => input.signal.addEventListener('abort', () => reject(new Error('synthetic-cancel-secret')), { once: true }));
  } });
  try {
    const p = await host.projects.open(project, AbortSignal.timeout(10000)), chat = await host.chats.create(p.id, 'Stop startup');
    const accepted = await host.manager.submit({ requestId: randomUUID(), chatId: chat.id, task: 'Explain', maxSteps: 16, mode: 'demo' });
    await started; await host.manager.stop(p.id, accepted.jobId);
    expect(await host.manager.wait(accepted.jobId)).toMatchObject({ state: 'interrupted', phase: 'cancelled', failure: { code: 'R1_CANCELLED' } });
  } finally { await host.shutdown(AbortSignal.timeout(10000)); host.close(); await rm(root, { recursive: true, force: true }); }
});

it('does not treat an unavailable project with stale non-git mode as exempt from agent lease', async () => {
  const root = await mkdtemp(join(tmpdir(), 'codryn-r3-agent-unavailable-')), project = join(root, 'project');
  const { mkdir } = await import('node:fs/promises'); await mkdir(project);
  let runtimeStarted = false;
  const host = await createR3Infrastructure({ userDataPath: join(root, 'profile'), runtimeFactory: () => async () => ({
    execute: async () => { runtimeStarted = true; throw new Error('unexpected_runtime'); }, close: () => undefined
  }) });
  try {
    const projectRecord = await host.projects.open(project, AbortSignal.timeout(10000)), chat = await host.chats.create(projectRecord.id, 'Unavailable lease');
    expect(projectRecord.mode).toBe('non-git');
    const originalGet = host.projects.get.bind(host.projects);
    let submitLookups = 0;
    const spy = vi.spyOn(host.projects, 'get').mockImplementation(async (id, signal) => {
      if (signal === undefined && ++submitLookups === 1) return originalGet(id, signal);
      if (signal !== undefined && signal.reason === undefined) return { ...projectRecord, available: false };
      return originalGet(id, signal);
    });
    const accepted = await host.manager.submit({ requestId: randomUUID(), chatId: chat.id, task: 'Inspect', maxSteps: 16, mode: 'demo' });
    const result = await host.manager.wait(accepted.jobId);
    expect(runtimeStarted).toBe(false);
    expect(result).toMatchObject({ state: 'interrupted', failure: { code: 'R3_PROJECT_UNAVAILABLE' } });
    spy.mockRestore();
  } finally { await host.shutdown(AbortSignal.timeout(10000)); host.close(); await rm(root, { recursive: true, force: true }); }
});

it.skipIf(process.platform !== 'win32')('registers a Git worktree agent before runtime creation and releases it after safe completion', async () => {
  const gitCandidates = ['C:\\Program Files\\Git\\cmd\\git.exe', 'C:\\Program Files\\Git\\bin\\git.exe'];
  const { execFileSync } = await import('node:child_process');
  const root = await mkdtemp(join(tmpdir(), 'codryn-r3-agent-lease-')), project = join(root, 'project');
  const { mkdir } = await import('node:fs/promises'); await mkdir(project);
  let git: string | undefined;
  for (const candidate of gitCandidates) {
    try { execFileSync(candidate, ['--version'], { stdio: 'ignore', windowsHide: true }); git = candidate; break; }
    catch { /* try the next supported Git installation */ }
  }
  if (!git) throw new Error('test_git_installation_unavailable');
  execFileSync(git, ['init', '--quiet', project], { windowsHide: true });
  const coordinationDb = join(project, '.git', 'codryn', 'git-coordination.sqlite');
  let releaseRuntime: () => void = () => undefined;
  const runtimeGate = new Promise<void>(resolve => { releaseRuntime = resolve; });
  let started = false;
  let jobId: string | undefined;
  let registrationDurationMs = 0;
  const originalRegister = GitResourceCoordinator.prototype.registerAgentRun;
  const registrationStarted = vi.spyOn(GitResourceCoordinator.prototype, 'registerAgentRun').mockImplementation(async function(this: GitResourceCoordinator, resource, worktreeId, runId, signal) {
    const startedAt = Date.now();
    try { return await originalRegister.call(this, resource, worktreeId, runId, signal); }
    finally { registrationDurationMs = Date.now() - startedAt; }
  });
  const host = await createR3Infrastructure({ userDataPath: join(root, 'profile'), runtimeFactory: () => async () => ({
    execute: async () => { started = true; await runtimeGate; throw new Error('synthetic completion'); },
    close: () => undefined
  }) });
  try {
    const projectRecord = await host.projects.open(project, AbortSignal.timeout(10000)), chat = await host.chats.create(projectRecord.id, 'Agent lease');
    const accepted = await host.manager.submit({ requestId: randomUUID(), chatId: chat.id, task: 'Inspect', maxSteps: 16, mode: 'demo' }); jobId = accepted.jobId;
    const runtimeStartDeadline = Date.now() + 25_000;
    while (!started && Date.now() < runtimeStartDeadline) await new Promise(resolve => setTimeout(resolve, 100));
    if (!started) throw new Error(`agent_runtime_not_started:register_calls=${registrationStarted.mock.calls.length}`);
    expect(started).toBe(true);
    console.info(`R4_AGENT_LEASE_REGISTER_MS=${registrationDurationMs}`);
    const coordination = new DatabaseSync(coordinationDb, { readOnly: true });
    try { expect(coordination.prepare('SELECT count(*) AS n FROM git_resource_agent_run').get()?.n).toBe(1); }
    finally { coordination.close(); }
    releaseRuntime();
    await host.manager.wait(accepted.jobId);
    const after = new DatabaseSync(coordinationDb, { readOnly: true });
    try { expect(after.prepare('SELECT count(*) AS n FROM git_resource_agent_run').get()?.n).toBe(0); }
    finally { after.close(); }
  } finally {
    releaseRuntime();
    await host.shutdown(AbortSignal.timeout(10000)).catch(() => undefined);
    if (jobId) await Promise.race([host.manager.wait(jobId).catch(() => undefined), new Promise(resolve => setTimeout(resolve, 1000))]);
    registrationStarted.mockRestore();
    try { host.close(); } catch { /* a failed assertion may leave the test host fail-closed */ }
    await rm(root, { recursive: true, force: true });
  }
}, 30_000);

it('serializes resume and submit through the same project start gate', async () => {
  const projectId = randomUUID(), chatId = randomUUID(), resumeRequestId = randomUUID(), resumeJobId = randomUUID();
  const submitInput: R3SubmitInput = { requestId: randomUUID(), chatId, task: 'New task', maxSteps: 16, mode: 'demo' };
  const resumeInput: R3SubmitInput = { requestId: resumeRequestId, chatId, task: 'Continue', maxSteps: 16, mode: 'demo' };
  const resumeAccepted = { requestId: resumeRequestId, jobId: resumeJobId, messageId: randomUUID(), duplicate: false };
  const resumeView = { jobId: resumeJobId, requestId: resumeRequestId, chatId, state: 'running', phase: 'waiting_for_user_input', failure: null };
  const records = new Map<string, { input: R3SubmitInput; projectId: string; accepted: { requestId: string; jobId: Uuid; messageId: Uuid; duplicate: boolean }; view: typeof resumeView }>();
  const views = new Map<string, typeof resumeView>();
  records.set(resumeRequestId, { input: resumeInput, projectId, accepted: resumeAccepted, view: resumeView });
  views.set(resumeJobId, resumeView);
  const requests = {
    getByRequestId: async (id: Uuid) => records.get(id) ?? null,
    accept: async (input: R3SubmitInput) => {
      const accepted = { requestId: uuidSchema.parse(input.requestId), jobId: randomUUID(), messageId: randomUUID(), duplicate: false };
      const view = { jobId: accepted.jobId, requestId: input.requestId, chatId: input.chatId, state: 'queued', phase: 'starting', failure: null } as typeof resumeView;
      views.set(accepted.jobId, view);
      records.set(input.requestId, { input, projectId, accepted, view: view as typeof resumeView });
      return accepted;
    },
    get: async (id: string) => views.get(id) ?? null,
    setState: async (id: string, state: string, failure?: unknown) => {
      const view = views.get(id);
      if (view) Object.assign(view, { state, ...(failure ? { failure } : {}) });
    },
    finish: async (id: string) => { const view = views.get(id); if (view) Object.assign(view, { state: 'finished', phase: 'complete' }); },
  };
  const heldProjects = new Set<string>();
  const operationLease = (id: string) => {
    if (heldProjects.has(id)) throw new Error('R3_PROJECT_BUSY');
    heldProjects.add(id);
    return () => heldProjects.delete(id);
  };
  let releaseSubmitProvider!: () => void;
  let submitProviderEntered!: () => void;
  const submitProviderReady = new Promise<void>(resolve => { submitProviderEntered = resolve; });
  const submitProviderGate = new Promise<void>(resolve => { releaseSubmitProvider = resolve; });
  let providerCalls = 0;
  let releaseRuntime!: () => void;
  const runtimeGate = new Promise<void>(resolve => { releaseRuntime = resolve; });
  const runtimeStarts: string[] = [];
  const manager = new DesktopRunManager({
    requests: requests as never,
    chats: { get: async () => ({ id: chatId, projectId, archived: false }) } as never,
    projections: {} as never,
    projects: { get: async () => ({ id: projectId, available: true, mode: 'non-git' }) } as never,
    providerAccess: { acquireRunLease: async () => {
      providerCalls += 1;
      if (providerCalls === 1) { submitProviderEntered(); await submitProviderGate; }
      return () => undefined;
    } } as never,
    operationLease,
    createRun: async ({ request }) => {
      runtimeStarts.push(request.requestId);
      return { execute: async () => { await runtimeGate; throw new Error('synthetic_run_finished'); }, close: () => undefined };
    },
  });
  try {
    const submit = manager.submit(submitInput);
    await submitProviderReady;
    const resume = manager.resume(resumeRequestId).then(() => 'resolved', error => error instanceof Error ? error.message : String(error));
    const resumeResult = await resume;
    releaseSubmitProvider();
    const accepted = await submit;
    await new Promise(resolve => setImmediate(resolve));

    releaseRuntime();
    await Promise.all([manager.wait(accepted.jobId), manager.wait(resumeJobId)]);
    expect(resumeResult).toBe('R3_PROJECT_BUSY');
    expect(runtimeStarts).toEqual([submitInput.requestId]);
  } finally {
    releaseSubmitProvider();
    releaseRuntime();
    await manager.shutdown(AbortSignal.timeout(10000));
  }
});

for (const failingCleanup of ['runtime.close', 'agent lease release'] as const) it(`persists recovery-required when ${failingCleanup} fails`, async () => {
  const projectId = randomUUID(), chatId = randomUUID(), requestId = randomUUID();
  const input: R3SubmitInput = { requestId, chatId, task: 'Inspect', maxSteps: 16, mode: 'demo' };
  const accepted = { requestId, jobId: randomUUID(), messageId: randomUUID(), duplicate: false };
  const view = { jobId: accepted.jobId, requestId, chatId, state: 'queued', phase: 'starting', failure: null };
  let finished = false, releaseAttempts = 0, acceptedAlready = false;
  const requests = {
    getByRequestId: async (id: Uuid) => id === requestId && acceptedAlready ? { input, projectId, accepted, view } : null,
    accept: async () => { acceptedAlready = true; return accepted; },
    get: async () => view,
    setState: async (_id: string, state: string, failure?: unknown) => { Object.assign(view, { state, ...(failure ? { failure } : {}) }); },
    finish: async () => { finished = true; Object.assign(view, { state: 'finished', phase: 'complete' }); },
  };
  const manager = new DesktopRunManager({
    requests: requests as never,
    chats: { get: async () => ({ id: chatId, projectId, archived: false }) } as never,
    projections: {} as never,
    projects: { get: async () => ({ id: projectId, available: true, mode: 'non-git' }) } as never,
    providerAccess: { acquireRunLease: async () => () => undefined } as never,
    acquireAgentRunLease: async () => async () => { releaseAttempts += 1; if (failingCleanup === 'agent lease release') throw new Error('release_failed'); },
    createRun: async () => ({
      execute: async () => ({ schemaVersion: 2, runId: randomUUID(), stepCount: 0, status: 'completed', finalText: '', changeSetId: null, verification: { status: 'unverified', recordId: null, reason: 'R3_READ_ONLY_RESULT' }, recoveryRequired: false }),
      close: () => { if (failingCleanup === 'runtime.close') throw new Error('close_failed'); },
    }),
  });
  try {
    const started = await manager.submit(input);
    const result = await manager.wait(started.jobId);
    expect(result).toMatchObject({ state: 'interrupted', failure: { code: 'R3_RECOVERY_REQUIRED' } });
    expect(finished).toBe(false);
    expect(releaseAttempts).toBe(failingCleanup === 'agent lease release' ? 1 : 0);
  } finally { await manager.shutdown(AbortSignal.timeout(10000)); }
});