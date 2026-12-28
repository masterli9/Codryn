import { conversationContextEventSchema, priorConversationSchema, runAgentRequestSchema, r2RunResultSchema, uuidSchema, type AgentRunFailureCode, type EventEnvelope, type ModelRequest, type ModelStreamEvent, type ModelTurn, type R2RunResult, type RunAgentRequest, type RunAgentResult, type ToolResult, type Uuid } from '@codryn/shared';
import type { Clock, DiagnosticLogger, EventStore, IdGenerator } from '../diagnostics/ports.js';
import { collectModelResponse, ModelResponseFailure } from './model-response-collector.js';
import type { ContextAssembler } from './context-assembler.js';
import type { AgentRunStore, ModelAdapter } from './ports.js';
import { R1PersistenceFailure } from './model.js';
import type { ToolRegistry } from '../tools/tool-registry.js';
import type { ToolExecutionHarness } from '../tools/tool-execution-harness.js';
import type { AgentRunState } from '../state/agent-run.js';
import { appendAssistantTurn, appendToolTurn, toolResultsFromHistory } from './model-history.js';
import { canComplete } from './r2-completion.js';
import type { ConversationSelection } from '../desktop/conversation-context.js';
import { projectChecksDiscoveredSchema } from '@codryn/shared';
import type { ProjectCheckCatalog } from '@codryn/shared';
import { questionTool, QuestionSuspended, validateQuestion } from '../desktop/question-service.js';
import type { QuestionBoundary } from '../desktop/question-service.js';

export interface R2ExecutionOptions {
  readonly workflow?: { selection: string; instructions: string; toolIds: readonly string[] };
  readonly questions?: QuestionBoundary;
  readonly onRunCreated?: (runId: Uuid) => Promise<void>;
  readonly prepareContext?: (runId: Uuid, signal: AbortSignal, step?: number) => Promise<readonly ModelRequest['context'][number][]>;
  readonly prepareModelTurn?: (request: ModelRequest, signal: AbortSignal) => Promise<ModelRequest>;
  readonly priorConversation?: ConversationSelection;
  readonly projectChecks?: ProjectCheckCatalog;
  readonly allowReadOnlyCompletion?: boolean;
  readonly onModelEvent?: (input:{runId:Uuid;step:number;event:ModelStreamEvent})=>Promise<void>;
  readonly onModelTurnCompleted?: (input:{runId:Uuid;step:number})=>Promise<void>;
  readonly projectId: string;
  readonly changeSetId: string | null;
  readonly openChangeSet?: (runId: Uuid) => Promise<string>;
  /** Read durable recovery state independently of the cancelled run signal. */
  readonly recoveryRequired: () => Promise<boolean>;
  readonly completion: () => Promise<{
    readonly changed: boolean;
    readonly verification: R2RunResult['verification'];
    readonly recoveryRequired: boolean;
    readonly pending: boolean;
  }>;
}

export interface RunAgentLoopDependencies {
  readonly contextAssembler: Pick<ContextAssembler, 'assemble'>;
  readonly model: ModelAdapter;
  readonly registry: ToolRegistry;
  readonly toolExecutionHarness: Pick<ToolExecutionHarness, 'execute'>;
  readonly agentRunStore: AgentRunStore;
  readonly eventStore: EventStore;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: DiagnosticLogger;
  readonly safeModelText?: (text:string)=>string;
}

const messages: Readonly<Record<AgentRunFailureCode, string>> = Object.freeze({
  R2_CONTEXT_POLICY_INVALID: 'The .codrynignore rules are invalid or unreadable.',
  R4_CONTEXT_POLICY_CHANGED: 'Project context rules changed during the operation.',
  R1_INPUT_INVALID: 'Agent run input is invalid.', R1_CONTEXT_REFERENCE_INVALID: 'Context reference is invalid.', R1_CONTEXT_LIMIT_EXCEEDED: 'Context limit exceeded.', R1_MODEL_CAPABILITY_MISSING: 'Model tool calling capability is missing.', R1_MODEL_ADAPTER_FAILED: 'Model adapter failed.', R1_MODEL_RESPONSE_UNSUPPORTED: 'Model response is unsupported.', R1_FAKE_SCENARIO_MISMATCH: 'Scripted model scenario mismatch.', R1_TOOL_UNKNOWN: 'Tool is not registered.', R1_TOOL_INPUT_INVALID: 'Tool input is invalid.', R1_TOOL_PERMISSION_DENIED: 'Tool permission was denied.', R1_TOOL_OUTPUT_INVALID: 'Tool output is invalid.', R1_TOOL_EXECUTION_FAILED: 'Tool execution failed.', R1_STEP_LIMIT_EXCEEDED: 'Agent run step limit exceeded.', R1_CANCELLED: 'Agent run cancelled.', R1_PERSISTENCE_FAILED: 'Agent run persistence failed.', R1_INTERNAL_ERROR: 'Agent run failed unexpectedly.'
});

function code(error: unknown): AgentRunFailureCode {
  if (error instanceof ModelResponseFailure || error instanceof R1PersistenceFailure) return error.code;
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string' && error.code in messages) return error.code as AgentRunFailureCode;
  return 'R1_INTERNAL_ERROR';
}

const diagnosticErrorKinds = new Set(['Error', 'TypeError', 'ZodError', 'AbortError', 'TimeoutError']);

function failureDiagnostics(error: unknown) {
  if (!(error instanceof Error)) return { kind: 'unknown' };
  const name = error.name;
  const kind = diagnosticErrorKinds.has(name) ? name : 'unknown';
  const stack = error.stack;
  const header = `${name}: ${error.message}\n`;
  if (typeof stack !== 'string' || !stack.startsWith(header)) return { kind };

  // Only report numeric coordinates from the packaged Electron main entry.
  const frame = /^[ \t]+at [^\r\n]*[\\/]\.webpack[\\/]main[\\/]index\.cjs:(\d{1,9}):(\d{1,9})\)?$/m;
  const limit = 8192;
  const frames = stack.slice(header.length, header.length + limit);
  const { read } = new TextEncoder().encodeInto(frames, new Uint8Array(limit));
  const scanned = frames.slice(0, read);
  // A truncated final frame could contain only part of the column number.
  const complete = header.length + read === stack.length ? scanned : scanned.slice(0, scanned.lastIndexOf('\n') + 1);
  const match = frame.exec(complete);
  if (!match) return { kind };
  return { kind, source: 'bundled_main', line: Number(match[1]), column: Number(match[2]) };
}

function policyFailureMessage(error: unknown, failure: AgentRunFailureCode): string | undefined {
  if (error instanceof Error && error.name === 'ReferencePreparationFailure') return error.message;
  if (failure === 'R4_CONTEXT_POLICY_CHANGED') return messages[failure];
  if (failure !== 'R2_CONTEXT_POLICY_INVALID') return undefined;
  if (!(error instanceof Error) || !/^Invalid \.codrynignore rule at line \d+: [a-z_]+\.$/.test(error.message)) return messages[failure];
  return error.message;
}

export class RunAgentLoop {
  constructor(private readonly dependencies: RunAgentLoopDependencies) {}

  async execute(input: RunAgentRequest, signal: AbortSignal): Promise<RunAgentResult> {
    const parsed = runAgentRequestSchema.safeParse(input);
    if (!parsed.success) return this.unpersisted(this.dependencies.ids.next(), 'R1_INPUT_INVALID');
    const request = parsed.data;
    const runId = this.dependencies.ids.next();
    let state: AgentRunState = 'idle';
    let steps = 0;
    try {
      const timestamp = this.timestamp();
      await this.dependencies.agentRunStore.createWithInitialEvent({ runId, requestId: request.requestId, state, task: request.task, maxSteps: request.maxSteps, stepCount: 0, adapterId: this.dependencies.model.descriptor.adapterId, modelId: this.dependencies.model.descriptor.modelId, createdAt: timestamp, updatedAt: timestamp }, this.event(runId, request.requestId, 'agent_run.created', { runId, maxSteps: request.maxSteps }));
      state = await this.transition(runId, request.requestId, state, 'preparing_context', steps);
      this.abort(signal);
      const context = await this.dependencies.contextAssembler.assemble({ task: request.task, project: { id: 'project' }, contextReferences: request.contextReferences }, signal);
      this.abort(signal);
      await this.append(runId, request.requestId, 'context.assembled', { sources: context.sources.map((source) => ({ path: source.path, contentHash: source.contentHash, byteLength: source.byteLength, reason: source.reason })), totalBytes: context.totalBytes });
      if (this.dependencies.model.descriptor.capabilities.toolCalling !== 'supported') throw { code: 'R1_MODEL_CAPABILITY_MISSING' };
      const results: ToolResult[] = [];
      const observedCallIds = new Set<Uuid>();
      while (true) {
        this.abort(signal);
        if (steps >= request.maxSteps) throw { code: 'R1_STEP_LIMIT_EXCEEDED' };
        state = await this.transition(runId, request.requestId, state, 'waiting_for_model', steps);
        const modelRequest: ModelRequest = { runId, task: request.task, project: { id: 'project' }, context: [...context.modelContent], tools: [...this.dependencies.registry.descriptors], previousToolResults: [...results], stepProgress: { currentStep: steps + 1, maxSteps: request.maxSteps } };
        await this.append(runId, request.requestId, 'model.requested', { step: steps + 1, toolCount: modelRequest.tools.length, contextSourceCount: modelRequest.context.length, previousToolResultCount: modelRequest.previousToolResults.length });
        let response;
        try { response = await collectModelResponse(this.dependencies.model.stream(modelRequest, signal), signal); }
        catch (error) {
          const failure = code(error);
          await this.append(runId, request.requestId, 'model.failed', { step: steps + 1, code: failure });
          throw error;
        }
        await this.append(runId, request.requestId, 'model.response_received', { step: steps + 1, kind: response.kind, ...(response.kind === 'final' ? { textLength: response.text.length } : { toolCallCount: response.calls.length }) });
        steps++;
        this.abort(signal);
        if (response.kind === 'final') {
          if (response.text.trim().length === 0) throw { code: 'R1_MODEL_RESPONSE_UNSUPPORTED' };
          state = await this.transition(runId, request.requestId, state, 'completed', steps);
          return { schemaVersion: 1, status: 'completed', runId, stepCount: steps, finalText: response.text, verification: { status: 'not_applicable', reason: 'R1_READ_ONLY_RUN' } };
        }
        state = await this.transition(runId, request.requestId, state, 'executing_tool', steps);
        for (const toolCall of response.calls) {
          if (observedCallIds.has(toolCall.callId)) throw { code: 'R1_MODEL_RESPONSE_UNSUPPORTED' };
          observedCallIds.add(toolCall.callId);
          this.abort(signal);
          results.push(await this.dependencies.toolExecutionHarness.execute(toolCall, runId, signal));
          this.abort(signal);
        }
      }
    } catch (error) {
      const failure = signal.aborted || code(error) === 'R1_CANCELLED' ? 'R1_CANCELLED' : code(error);
      if (failure === 'R1_INTERNAL_ERROR') await this.logUnknownFailure(request.requestId);
      if (failure === 'R1_PERSISTENCE_FAILED') return this.unpersisted(request.requestId, failure, runId, steps);
      try {
        const terminal = failure === 'R1_CANCELLED' ? 'cancelled' : 'failed';
        await this.transition(runId, request.requestId, state, terminal, steps, failure === 'R1_CANCELLED' ? undefined : failure);
      } catch { return this.unpersisted(request.requestId, 'R1_PERSISTENCE_FAILED', runId, steps); }
      return failure === 'R1_CANCELLED'
        ? { schemaVersion: 1, status: 'cancelled', runId, stepCount: steps, failure: { code: failure, message: messages[failure] }, verification: { status: 'not_applicable', reason: 'R1_READ_ONLY_RUN' } }
        : { schemaVersion: 1, status: 'failed', runId, stepCount: steps, failure: { code: failure, message: policyFailureMessage(error, failure) ?? messages[failure] }, verification: { status: 'not_applicable', reason: 'R1_READ_ONLY_RUN' } };
    }
  }

  async executeR2(input: RunAgentRequest, signal: AbortSignal, options: R2ExecutionOptions): Promise<R2RunResult> {
    const parsed = runAgentRequestSchema.safeParse(input);
    const projectId = (() => { try { return uuidSchema.parse(options.projectId); } catch { return null; } })();
    const resumed = options.questions?.resume;
    const runId = resumed?.runId ?? this.dependencies.ids.next();
    if (!parsed.success || projectId === null) return this.r2Failure(runId, 0, 'unverified', null, 'R2 input or project identity is invalid.', false);
    const request = parsed.data;
    let state: AgentRunState = resumed ? 'waiting_for_user_input' : 'idle';
    let steps = resumed?.stepCount ?? 0;
    let activeChangeSetId = resumed?.changeSetId ?? options.changeSetId;
    let history: ModelTurn[] = resumed?.history.map(turn => turn.kind === 'tool' && turn.result.ok && typeof turn.result.output === 'object'
      ? { ...turn, result: { ...turn.result, output: { status: 'stale', reason: 'Prior tool output requires a fresh read after a user decision.' } } } : turn) ?? [];
    // Preserve the accepted question result while marking earlier file/tool data stale.
    const acceptedAnswer = resumed?.history.at(-1);
    if (acceptedAnswer) history[history.length - 1] = acceptedAnswer;
    const observedCallIds = new Set<Uuid>();
    let failedTool = resumed?.failedTool ?? false;
    let stage: 'run' | 'prepare_model_turn' = 'run';
    for (const turn of history) if (turn.kind === 'assistant') for (const call of turn.calls) observedCallIds.add(call.callId);
    try {
      const timestamp = this.timestamp();
      if (!resumed) await this.dependencies.agentRunStore.createWithInitialEvent({ runId, requestId: request.requestId, state, task: request.task, maxSteps: request.maxSteps, stepCount: 0, adapterId: this.dependencies.model.descriptor.adapterId, modelId: this.dependencies.model.descriptor.modelId, createdAt: timestamp, updatedAt: timestamp }, this.event(runId, request.requestId, 'agent_run.created', { runId, maxSteps: request.maxSteps, profile: 'change' }));
      await options.onRunCreated?.(runId);
      if (activeChangeSetId === null && options.openChangeSet !== undefined) activeChangeSetId = await options.openChangeSet(runId);
      state = await this.transition(runId, request.requestId, state, 'preparing_context', steps);
      this.abort(signal);
      let context = options.prepareContext
        ? { modelContent: await options.prepareContext(runId, signal, steps + 1) }
        : await this.dependencies.contextAssembler.assemble({ task: request.task, project: { id: projectId }, contextReferences: request.contextReferences }, signal);
      this.abort(signal);
      if ('sources' in context) await this.append(runId, request.requestId, 'context.assembled', { sources: context.sources.map((source) => ({ path: source.path, contentHash: source.contentHash, byteLength: source.byteLength, reason: source.reason })), totalBytes: context.totalBytes });
      const projectChecks = options.projectChecks;
      if(options.workflow)await this.append(runId,request.requestId,'workflow.selected',{selection:options.workflow.selection});
      if (projectChecks && projectChecks.level !== 'unsupported') {
        const { level, framework, typescriptVersion, reasons, checks } = projectChecks;
        await this.append(runId, request.requestId, 'project.checks_discovered', projectChecksDiscoveredSchema.parse({
          level, framework, typescriptVersion, reasons, checks: checks.map(({ kind, available, reason }) => ({ kind, available, reason }))
        }));
      }
      const selection = options.priorConversation;
      const conversation = selection ? priorConversationSchema.parse(selection.messages) : undefined;
      if (selection && conversation) {
        await this.append(runId, request.requestId, 'conversation.context_selected', conversationContextEventSchema.parse({
          messageIds: selection.messageIds, messageCount: conversation.length, byteLength: selection.byteLength,
          truncated: selection.truncated, reason: selection.reason
        }));
      }
      if (this.dependencies.model.descriptor.capabilities.toolCalling !== 'supported') throw { code: 'R1_MODEL_CAPABILITY_MISSING' };
      let contextStep = steps;
      while (true) {
        this.abort(signal);
        if (steps >= request.maxSteps) throw { code: 'R1_STEP_LIMIT_EXCEEDED' };
        if (contextStep !== steps) {
          context = options.prepareContext
            ? { modelContent: await options.prepareContext(runId, signal, steps + 1) }
            : await this.dependencies.contextAssembler.assemble({task:request.task,project:{id:projectId},contextReferences:request.contextReferences},signal);
          contextStep = steps;
        }
        state = await this.transition(runId, request.requestId, state, 'waiting_for_model', steps);
        const previousToolResults = toolResultsFromHistory(history);
        let modelRequest: ModelRequest = {
          runId, task: request.task, project: { id: projectId }, context: [...context.modelContent],
          tools: [...this.dependencies.registry.descriptors.filter(tool=>!options.workflow||options.workflow.toolIds.includes(tool.toolId)), ...(options.questions ? [questionTool] : [])], previousToolResults, history: [...history],
          stepProgress: { currentStep: steps + 1, maxSteps: request.maxSteps },
          ...(options.workflow?{workflowInstructions:options.workflow.instructions}:{}),
          ...(conversation?.length ? { priorConversation: conversation } : {}),
          ...(projectChecks?.checks.length ? { recommendedChecks: projectChecks.checks } : {})
        };
        if (options.prepareModelTurn) {
          stage = 'prepare_model_turn';
          modelRequest = await options.prepareModelTurn(modelRequest, signal);
          stage = 'run';
          history = [...(modelRequest.history ?? [])];
        }
        await this.append(runId, request.requestId, 'model.requested', { step: steps + 1, profile: 'change', toolCount: modelRequest.tools.length, contextSourceCount: modelRequest.context.length, previousToolResultCount: previousToolResults.length });
        const onModelEvent = options.onModelEvent;
        const response = await collectModelResponse(this.dependencies.model.stream(modelRequest, signal), signal, { allowCommentaryWithToolCalls: true, ...(onModelEvent === undefined ? {} : { onValidatedEvent: (event:ModelStreamEvent)=>onModelEvent({runId,step:steps+1,event}) }) });
        await options.onModelTurnCompleted?.({runId,step:steps+1});
        await this.append(runId, request.requestId, 'model.response_received', { step: steps + 1, kind: response.kind, ...(response.kind === 'final' ? { textLength: response.text.length } : { toolCallCount: response.calls.length, commentaryLength: response.text?.length ?? 0 }) });
        steps += 1;
        this.abort(signal);
        if (response.kind === 'final') {
          const completion = await options.completion();
          const readOnly = options.allowReadOnlyCompletion === true && !completion.changed && !completion.pending && !completion.recoveryRequired && !failedTool;
          const allowed = readOnly || canComplete({ ...completion, verification: completion.verification.status });
          const result = r2RunResultSchema.parse({ schemaVersion: 2, runId, stepCount: steps, status: allowed ? 'completed' : 'failed', finalText: this.dependencies.safeModelText?.(response.text) ?? response.text, changeSetId: activeChangeSetId, verification: readOnly ? { status: 'unverified', recordId: null, reason: 'R3_READ_ONLY_RESULT' } : completion.verification, recoveryRequired: completion.recoveryRequired });
          await this.persistR2Detail(runId, result, allowed ? undefined : 'R1_TOOL_EXECUTION_FAILED');
          state = await this.transition(runId, request.requestId, state, allowed ? 'completed' : 'failed', steps, allowed ? undefined : 'R1_TOOL_EXECUTION_FAILED');
          return result;
        }
        if (response.calls.some(call => call.toolId === 'ask_user')) {
          const call = response.calls[0];
          if (!options.questions || response.calls.length !== 1 || !call || call.toolVersion !== 1) throw { code: 'R1_MODEL_RESPONSE_UNSUPPORTED' };
          const safe = this.dependencies.safeModelText ?? (text => text);
          const question = validateQuestion(call.arguments, safe);
          history = appendAssistantTurn(history, safe(response.text ?? ''), response.calls);
          await options.questions.save(question, { runId, stepCount: steps, changeSetId: activeChangeSetId, history, failedTool });
          throw new QuestionSuspended();
        }
        history = appendAssistantTurn(history, response.text ?? '', response.calls);
        state = await this.transition(runId, request.requestId, state, 'executing_tool', steps);
        for (const toolCall of response.calls) {
          if(options.workflow&&!options.workflow.toolIds.includes(toolCall.toolId))throw {code:'R1_TOOL_PERMISSION_DENIED'};
          if (observedCallIds.has(toolCall.callId)) throw { code: 'R1_MODEL_RESPONSE_UNSUPPORTED' };
          observedCallIds.add(toolCall.callId);
          this.abort(signal);
          const result = await this.dependencies.toolExecutionHarness.execute(toolCall, runId, signal, { projectId, runId, callId: toolCall.callId }, async phase => { if(state!==phase)state=await this.transition(runId,request.requestId,state,phase,steps); });
          failedTool ||= !result.ok || (result.ok&&typeof result.output==='object'&&result.output!==null&&!Array.isArray(result.output)&&'status' in result.output&&['rejected','failed','timed_out','cancelled','termination_failed','conflicted','recovery_required'].includes(String(result.output.status)));
          history = appendToolTurn(history, result);
          if (!result.ok && result.error.code === 'R2_PERMISSION_PENDING') throw { code: 'R1_TOOL_PERMISSION_DENIED' };
        }
      }
    } catch (error) {
      if (error instanceof QuestionSuspended) throw error;
      const cancelled = signal.aborted || code(error) === 'R1_CANCELLED';
      const failureCode = cancelled ? 'R1_CANCELLED' : code(error);
      if (failureCode === 'R1_INTERNAL_ERROR') await this.logUnknownFailure(request.requestId, { stage, error });
      let recoveryRequired = true;
      try { recoveryRequired = await options.recoveryRequired(); }
      catch { /* An unavailable journal cannot establish that recovery is unnecessary. */ }
      try {
        const terminal = cancelled ? 'cancelled' : 'failed';
        await this.transition(runId, request.requestId, state, terminal, steps, cancelled ? undefined : failureCode);
      } catch { /* The stable R2 result remains explicit about its unverified state. */ }
      const reason = cancelled ? 'The R2 run was cancelled.' : policyFailureMessage(error, failureCode) ?? 'The R2 run did not reach a verified completion.';
      const result = this.r2Failure(runId, steps, 'unverified', activeChangeSetId, reason, recoveryRequired, cancelled ? 'cancelled' : 'failed');
      try { await this.persistR2Detail(runId, result, failureCode); } catch { /* The terminal projection remains the fallback when detail persistence fails. */ }
      return result;
    }
  }

  private r2Failure(runId: Uuid, stepCount: number, status: R2RunResult['verification']['status'], changeSetId: string | null, reason: string, recoveryRequired: boolean, runStatus: R2RunResult['status'] = 'failed'): R2RunResult {
    return r2RunResultSchema.parse({ schemaVersion: 2, runId, stepCount, status: runStatus, finalText: '', changeSetId, verification: { status, recordId: null, reason }, recoveryRequired });
  }

  private async persistR2Detail(runId: Uuid, result: R2RunResult, failureCode?: AgentRunFailureCode): Promise<void> {
    if (this.dependencies.agentRunStore.saveR2Detail === undefined) return;
    try {
      await this.dependencies.agentRunStore.saveR2Detail(runId, { result, ...(failureCode === undefined ? {} : { failureCode }) });
    } catch {
      throw new R1PersistenceFailure('AGENT_RUN_WRITE_FAILED');
    }
  }

  private async transition(runId: Uuid, requestId: Uuid, from: AgentRunState, to: AgentRunState, stepCount: number, failureCode?: AgentRunFailureCode): Promise<AgentRunState> {
    await this.dependencies.agentRunStore.transitionWithEvent({ runId, from, to, stepCount, ...(failureCode === undefined ? {} : { failureCode }), updatedAt: this.timestamp(), event: this.event(runId, requestId, `agent_run.${to === 'completed' || to === 'cancelled' || to === 'failed' ? to : 'state_changed'}`, { runId, from, to, stepCount, ...(failureCode === undefined ? {} : { failureCode }) }) });
    return to;
  }

  private unpersisted(requestId: Uuid, failure: AgentRunFailureCode, runId = requestId, stepCount = 0): RunAgentResult {
    return { schemaVersion: 1, status: 'failed', runId, stepCount, failure: { code: failure, message: messages[failure] }, verification: { status: 'not_applicable', reason: 'R1_READ_ONLY_RUN' } };
  }
  private async append(runId: Uuid, requestId: Uuid, eventType: string, payload: EventEnvelope['payload']): Promise<void> {
    try { await this.dependencies.eventStore.append(this.event(runId, requestId, eventType, payload)); }
    catch { throw new R1PersistenceFailure('AGENT_RUN_WRITE_FAILED'); }
  }
  private abort(signal: AbortSignal): void { if (signal.aborted) throw { code: 'R1_CANCELLED' }; }
  private async logUnknownFailure(correlationId: Uuid, diagnostic?: { stage: 'run' | 'prepare_model_turn'; error: unknown }): Promise<void> {
    try {
      const details = diagnostic ? { stage: diagnostic.stage, ...failureDiagnostics(diagnostic.error) } : {};
      await this.dependencies.logger.write({
        level: 'error', event: 'r1.agent_run.unknown_failure', occurredAt: this.timestamp(),
        correlationId, data: { code: 'R1_INTERNAL_ERROR', ...details }
      });
    } catch { /* Logging is never allowed to replace the stable result. */ }
  }
  private event(runId: Uuid, requestId: Uuid, eventType: string, payload: EventEnvelope['payload']): EventEnvelope { return { eventId: this.dependencies.ids.next(), eventType, eventVersion: 1, correlationId: requestId, occurredAt: this.timestamp(), source: 'core', sessionId: runId, payload }; }
  private timestamp() { return this.dependencies.clock.now() as EventEnvelope['occurredAt']; }
}
