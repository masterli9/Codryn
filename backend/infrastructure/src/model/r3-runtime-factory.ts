import { realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { selectConversationContext,StreamBatcher,type CommandResult,type DesktopRuntimeFactory,type ModelAdapter } from '@codryn/core';
import type { ModelStreamEvent, R4ContextAuditSource } from '@codryn/shared';
import type { R3InfrastructureResources } from '../create-r3-infrastructure.js';
import { createR2Infrastructure } from '../create-r2-infrastructure.js';
import { StreamRedactor } from '../logging/stream-redactor.js';
import { createR3Provider } from './r3-provider-factory.js';
import { safeProviderError } from './provider-connection-test.js';
import { prepareDesktopContext } from '../context/prepare-desktop-context.js';
import { SqliteConversationReader } from '../persistence/sqlite-conversation-reader.js';
import { inspectProjectChecks } from '../typescript/project-check-discovery.js';
import { createProjectCheckClassifier } from '../typescript/project-check-classifier.js';
import type { TypeScriptQueryRunner } from '../typescript/typescript-query-client.js';
import { gitBranchSchema, questionCheckpointSchema } from '@codryn/shared';
import { prepareBuiltinWorkflow } from '../extensions/builtin-catalog.js';
import { isDirectGitInvocation } from '../git/direct-git-invocation.js';
import { gitExecutable } from '../git/local-git-command.js';
import { verifiedGitExecutable } from '../git/windows-git-mutation-executor.js';

const safeGitFailures = new Set([
  'R3_PROJECT_BUSY', 'R3_STALE_VIEW', 'R3_RECOVERY_REQUIRED', 'R4_GIT_UNSAFE',
  'R4_GIT_MUTATION_FAILED', 'R4_GIT_MUTATION_INDETERMINATE', 'R4_GIT_MUTATION_TIMEOUT',
  'R4_GIT_CANCELLED', 'R4_GIT_MUTATION_UNSUPPORTED'
]);
export function createDesktopRuntimeFactory(options:R3InfrastructureResources&{userDataPath:string;nodeExecutable:string|null;typescriptCli?:string;typescriptQueries?:TypeScriptQueryRunner;providerFactory?:typeof createR3Provider}):DesktopRuntimeFactory {
  return async input=>{
    const root=await options.projects.root(input.projectId),abort=new AbortController(),signal=AbortSignal.any([input.signal,abort.signal]);
    const keys:string[]=[];
    if(await options.secrets.state('openai')==='stored')keys.push(await options.secrets.read('openai'));
    const safe=(text:string)=>{const redact=new StreamRedactor({secrets:keys});const result=redact.push('model',text)+redact.finish('model');redact.dispose();return result;};
    const resume = options.questions.claim(input.request.requestId);
    const safeCheckpoint = (value: unknown): unknown => {
      if (typeof value === 'string') return safe(value);
      if (Array.isArray(value)) return value.map(safeCheckpoint);
      if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, safeCheckpoint(item)]));
      return value;
    };
    const candidates=await new SqliteConversationReader(options.database).readCandidates(input.request.chatId,input.request.requestId);
    const priorConversation=selectConversationContext(candidates.map(pair=>({
      user:{...pair.user,text:safe(pair.user.text)},assistant:{...pair.assistant,text:safe(pair.assistant.text)}
    })));
    const projectChecks=await inspectProjectChecks(root,options.nodeExecutable,signal,options.typescriptCli);
    const provider=await (options.providerFactory??createR3Provider)({mode:input.request.mode,secrets:options.secrets,ids:options.ids,projectRoot:root,nodeExecutable:options.nodeExecutable});
    if(resume?.providerState!==undefined){
      if(!provider.model.restoreContinuation){provider.dispose();throw new Error('R3_RECOVERY_REQUIRED');}
      provider.model.restoreContinuation(resume.providerState);
    }
    const streams=new Map<number,{redactor:StreamRedactor;batcher:StreamBatcher;sealed:boolean}>();
    const getStream=(step:number)=>{
      let value=streams.get(step);if(!value){value={redactor:new StreamRedactor({secrets:keys}),sealed:false,batcher:new StreamBatcher({flushBytes:4096,flushMs:50,write:(sequence,text)=>options.projections.appendAssistant(input.request.requestId,step,sequence,text),onError:()=>abort.abort()})};streams.set(step,value);}return value;
    };
    let usageKnown=true,inputTokens=0,outputTokens=0;
    const model:ModelAdapter={descriptor:provider.model.descriptor,async *stream(request,runSignal){
      let usage:Extract<ModelStreamEvent,{type:'usage'}>|undefined;
      try{
        for await(const event of provider.model.stream(request,runSignal)){
          if(event.type==='usage')usage=event;
          yield event;
        }
      }catch(error){await options.projections.setProviderError(input.request.requestId,safeProviderError(error));throw error;}
      finally{
        if(!usage)usageKnown=false;
        if(usage&&Number.isSafeInteger(usage.inputTokens)&&Number.isSafeInteger(usage.outputTokens)&&usage.inputTokens>=0&&usage.outputTokens>=0){inputTokens+=usage.inputTokens;outputTokens+=usage.outputTokens;}
        else if(usage)usageKnown=false;
        if(usageKnown)await options.projections.setUsage(input.request.requestId,{inputTokens,outputTokens});
        else options.database.prepare('UPDATE desktop_jobs SET usage_json=NULL WHERE request_id=?').run(input.request.requestId);
      }
    }};
    const output=new Map<string,{redactor:StreamRedactor;stdout:StringDecoder;stderr:StringDecoder;stdoutBatch:StreamBatcher;stderrBatch:StreamBatcher}>(),permissionIds=new Set<string>();
    const commandStream=(callId:string)=>{
      let stream=output.get(callId);if(!stream){const make=(channel:'stdout'|'stderr')=>new StreamBatcher({flushBytes:4096,flushMs:50,write:(_sequence,text)=>options.projections.appendOutput(input.request.requestId,callId,channel,text,false),onError:()=>abort.abort()});stream={redactor:new StreamRedactor({secrets:keys}),stdout:new StringDecoder('utf8'),stderr:new StringDecoder('utf8'),stdoutBatch:make('stdout'),stderrBatch:make('stderr')};output.set(callId,stream);}return stream;
    };
    let runtime:Awaited<ReturnType<typeof createR2Infrastructure>>;
    let preparedAudit:{runId:string;step:number;sources:readonly R4ContextAuditSource[]}|null=null;
    try {
      runtime=await createR2Infrastructure({userDataPath:options.userDataPath,projectRoot:root,database:options.database,model,workspaceObserver:{inspect:async signal=>(await options.observer(input.projectId)).inspect(signal)},workspaceStore:options.workspace,allowReadOnlyCompletion:true,onRunCreated:input.onRunCreated,
        questions: {
          ...(resume ? { resume } : {}),
          save: async (question, checkpoint) => {
            const providerState=provider.model.saveContinuation?.(checkpoint.history);
            await options.questions.create(input.request.chatId,input.request.requestId,question,questionCheckpointSchema.parse(safeCheckpoint({...checkpoint,...(providerState===undefined?{}:{providerState})})));
          }
        },
        ...(input.request.workflow ? {workflow:{selection:input.request.workflow,...prepareBuiltinWorkflow(input.request.workflow)}} : {}),
        priorConversation,
        projectChecks:projectChecks.catalog,
        classifyCheck:createProjectCheckClassifier(root,projectChecks,options.nodeExecutable,options.typescriptCli),
        ...(options.typescriptQueries ? { typescriptQueries: options.typescriptQueries } : {}),
        prepareContext:async(runId,signal,step=1)=>{
          try{
            return await prepareDesktopContext({...options,recordContextAudit:async(_requestId,_runId,sources)=>{
              preparedAudit={runId,step,sources};
            }},input.request,input.projectId,root,runId,safe,signal,priorConversation,step);
          }catch(error){
            const blocked=preparedAudit;
            if(blocked)await options.recordContextAudit(input.request.requestId,runId,blocked.sources,step);
            throw error;
          }
        },
        prepareModelTurn:async request=>{
          if(preparedAudit){
            const audit=preparedAudit;
            const sources=audit.sources.map((item):R4ContextAuditSource=>{
              const used=item.status==='omitted'||item.source==='user_text'
                ||(item.source==='chat_history'?!!request.priorConversation?.length:request.context.some(source=>source.path===item.path&&source.contentHash===item.hash));
              if(used)return item;
              return {source:item.source,...(item.path?{path:item.path}:{}),...(item.hash?{hash:item.hash}:{}),...(item.sourceId?{sourceId:item.sourceId}:{}),
                bytes:0,status:'omitted',reason:'stale_context'};
            });
            await options.recordContextAudit(input.request.requestId,audit.runId,sources,audit.step);
            preparedAudit=null;
          }
          return request;
        },
        trustedVerificationExecutable:options.nodeExecutable??'__unavailable_node__',safeModelText:safe,safeToolInput:args=>!keys.some(key=>JSON.stringify(args).includes(key)),
        onModelEvent:async({step,event})=>{if(event.type==='text_delta'){const stream=getStream(step);await stream.batcher.push(stream.redactor.push('model',event.text));}},
        onModelTurnCompleted:async({step})=>{const stream=streams.get(step);if(stream){await stream.batcher.push(stream.redactor.finish('model'));await stream.batcher.close('complete');await options.projections.sealAssistant(input.request.requestId,step,'complete');stream.sealed=true;}},
        permissionResponder:permission=>{permissionIds.add(permission.id);return options.permissionBroker.wait(permission.id,permission.digest,signal);},
        prepareCommandApproval: async (spec, toolSignal, actor) => {
          if (!await isDirectGitInvocation(spec.executable, root)) return null;
          const proposed = spec.executable.trim();
          const candidate = isAbsolute(proposed) ? proposed : resolve(root, proposed);
          const canonical = await realpath(candidate).catch(() => undefined);

          const branch = gitBranchSchema.safeParse(spec.args[1]);
          const cwd = isAbsolute(spec.cwd) ? await realpath(spec.cwd).catch(() => undefined) : undefined;
          if (cwd === undefined || relative(root, cwd) !== ''
            || spec.args[0] !== 'branch' || spec.args.length !== 2 || !branch.success || /^HEAD$/iu.test(branch.data)) throw new Error('R4_GIT_UNSAFE');

          const launcher = await realpath(await gitExecutable());
          const direct = await verifiedGitExecutable(launcher);
          const trustedInvocation = /^(?:git|git\.exe)$/iu.test(proposed)
            || (canonical !== undefined && [launcher, direct].some(path => relative(path, canonical) === ''));
          if (!trustedInvocation) throw new Error('R4_GIT_UNSAFE');

          const snapshot = await options.agentGit.status(input.projectId, toolSignal);
          if (!snapshot.snapshotId || snapshot.limited || snapshot.reason || !snapshot.head || snapshot.projectPrefix) {
            throw new Error('R4_GIT_UNSAFE');
          }
          const snapshotId = snapshot.snapshotId;
          return {
            binding: JSON.stringify({ action: 'createBranch', snapshotId, branch: branch.data }),
            execute: async signal => {
              const started = Date.now();
              const executionSignal = AbortSignal.any([signal, AbortSignal.timeout(spec.timeoutMs)]);
              let result: CommandResult;
              try {
                await options.agentGit.createBranch(input.projectId, actor.callId, snapshotId, branch.data, executionSignal);
                result = { status: 'succeeded', exitCode: 0, stdout: '', stderr: '', truncated: false,
                  durationMs: Date.now() - started, treeStopped: true };
              } catch (error) {
                const code = error instanceof Error && safeGitFailures.has(error.message) ? error.message : 'R4_GIT_MUTATION_FAILED';
                const status = code === 'R4_GIT_MUTATION_INDETERMINATE' ? 'termination_failed'
                  : signal.aborted ? 'cancelled'
                    : executionSignal.aborted || code === 'R4_GIT_MUTATION_TIMEOUT' ? 'timed_out' : 'failed';
                result = { status, exitCode: null, stdout: '', stderr: code.slice(0, spec.maxOutputBytes), truncated: code.length > spec.maxOutputBytes,
                  durationMs: Date.now() - started, treeStopped: false };
              }
              await options.ownedCommands.recordResult(actor, result);
              return result;
            }
          };
        },
        commandHooks:{owned:(actor,evidence)=>options.ownedCommands.recordOwned(actor,evidence),output:(actor,chunk)=>{const stream=commandStream(actor.callId),decoder=chunk.stream==='stdout'?stream.stdout:stream.stderr,batcher=chunk.stream==='stdout'?stream.stdoutBatch:stream.stderrBatch;void batcher.push(stream.redactor.push(chunk.stream,decoder.write(Buffer.from(chunk.bytes)))).catch(()=>abort.abort());},result:async(actor,result)=>{
          const stream=commandStream(actor.callId);
          for(const channel of ['stdout','stderr'] as const){const decoder=channel==='stdout'?stream.stdout:stream.stderr,batcher=channel==='stdout'?stream.stdoutBatch:stream.stderrBatch;await batcher.push(stream.redactor.push(channel,decoder.end())+stream.redactor.finish(channel));await batcher.close('complete');}
          await options.ownedCommands.recordResult(actor,result);
          return {...result,stdout:safe(result.stdout),stderr:safe(result.stderr)};
        }}
      });
    }catch(error){provider.dispose();keys.splice(0);throw error;}
    return {execute:async()=>{
      try{return await runtime.agentLoop.executeR2({requestId:input.request.requestId,projectRoot:root,task:input.request.task,maxSteps:input.request.maxSteps,contextReferences:[]},signal);}
      finally{
        for(const [step,stream] of streams)if(!stream.sealed){try{await stream.batcher.push(stream.redactor.finish('model'));await stream.batcher.close('interrupted');}catch{abort.abort();}await options.projections.sealAssistant(input.request.requestId,step,'interrupted');}
      }
    },close(){runtime.close();provider.dispose();keys.splice(0);for(const stream of streams.values())stream.redactor.dispose();for(const stream of output.values())stream.redactor.dispose();for(const id of permissionIds)options.permissionBroker.release(id);}};
  };
}
