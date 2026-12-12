import { collectModelResponse, RunR0Diagnostics } from '@codryn/core';
import { createR0Infrastructure,createR3Infrastructure,createDesktopRuntimeFactory,createR3Provider } from '@codryn/infrastructure';
import { app, safeStorage } from 'electron';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { runRepoMapWorker } from '@codryn/infrastructure';
import { TypeScriptQueryClient } from '@codryn/infrastructure';
import { ElectronSecretProtector } from './secrets/electron-secret-protector.js';
import { resolveNodeRuntime } from './runtime/node-runtime.js';
import { desktopTestCommitSuggestion, desktopTestProvider } from './testing/desktop-test-provider.js';
import type { DesktopTestScenario } from './testing/desktop-test-provider.js';

export interface ApplicationServices {
  readonly runR0Diagnostics: RunR0Diagnostics;
  close(): void;
}

export function createDesktopTypeScriptQueryClient() {
  const directory = app.isPackaged ? join(process.resourcesPath, 'app.asar.unpacked', '.webpack', 'main') : __dirname;
  return new TypeScriptQueryClient(join(directory, 'typescript-query-worker.js'),
    app.isPackaged ? { standardLibrary: join(process.resourcesPath, 'typescript', 'lib') } : {});
}

export async function createDesktopApplicationServices(userDataPath:string,testScenario?:DesktopTestScenario){
  const workerPath = app.isPackaged
    ? join(process.resourcesPath, 'app.asar.unpacked', '.webpack', 'main', 'repo-map-worker.js')
    : join(__dirname, 'repo-map-worker.js');
  return createR3Infrastructure({userDataPath,repoMapWorker:request=>runRepoMapWorker(workerPath,request),secretProtector:new ElectronSecretProtector(safeStorage),runtimeFactory:resources=>async input=>{
    const runtime=await resolveNodeRuntime(input.signal,await resources.projects.root(input.projectId));
    const client = createDesktopTypeScriptQueryClient();
    try {
      const run = await createDesktopRuntimeFactory({...resources,userDataPath,nodeExecutable:runtime.executable,typescriptQueries:client,
        ...(app.isPackaged?{typescriptCli:join(process.resourcesPath,'typescript','bin','tsc')}:{}),
        ...(testScenario&&testScenario!=='git-commit-message'?{providerFactory:desktopTestProvider(testScenario)}:{})})(input);
      return { ...run, close: () => { void client.close(); run.close(); } };
    } catch (error) { await client.close(); throw error; }
  },commitSuggestion:async(task,mode,projectRoot,secrets,signal)=>{
    if(testScenario==='git-commit-message'&&mode==='demo')return desktopTestCommitSuggestion(task);
    if(mode!=='openai')throw new Error('R4_GIT_SUGGESTION_UNAVAILABLE');
    const provider=await createR3Provider({mode,projectRoot,secrets,ids:{next:randomUUID}});
    try {
      const result=await collectModelResponse(provider.model.stream({runId:randomUUID(),task,project:{id:'staged-changes'},context:[],tools:[],previousToolResults:[]},signal),signal);
      if(result.kind!=='final')throw new Error('R4_GIT_SUGGESTION_UNAVAILABLE');
      return result.text;
    } finally {provider.dispose();}
  },preflight:async(mode,root)=>{if(mode==='demo'){const runtime=await resolveNodeRuntime(AbortSignal.timeout(6000),root);if(!runtime.available)throw new Error('R3_RUNTIME_UNAVAILABLE');try{const provider=await createR3Provider({mode,projectRoot:root,nodeExecutable:runtime.executable,ids:{next:randomUUID},secrets:{state:async()=> 'missing',read:async()=>{throw new Error('R3_SECRET_UNAVAILABLE');},save:async()=>undefined,remove:async()=>undefined}});provider.dispose();}catch{throw new Error('R3_INPUT_INVALID');}}}});
}

export async function createApplicationServices(
  userDataPath: string,
  fixtureDirectory: string
): Promise<ApplicationServices> {
  const infrastructure = await createR0Infrastructure({ userDataPath, fixtureDirectory });
  return {
    runR0Diagnostics: new RunR0Diagnostics(infrastructure),
    close: () => infrastructure.close()
  };
}
