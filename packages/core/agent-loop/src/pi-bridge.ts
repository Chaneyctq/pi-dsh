// FIXME: Pi Agent Core 0.84.3 does not expose the assistant-attempt and external
// tool-batch boundaries separately. This bridge targets the narrow patched
// whole-batch hook while DSH remains authoritative for requests and persistence.

import { runAgentLoop } from '@earendil-works/pi-agent-core'
import type {
  AgentEvent,
  AgentLoopConfig,
  AgentMessage,
  AgentTool,
  ExternalToolBatchResult,
  StreamFn,
} from '@earendil-works/pi-agent-core'
import {
  ToolCallId,
  type ContentBlock,
  type FinishReason,
  type Message,
  type StreamChunk,
  type ToolCallBlock,
  type ToolSchema,
  type TokenUsage,
} from '@deepseek-ai/dsh-llm'
import {
  createAssistantMessageEventStream,
  type AssistantMessage as PiAssistantMessage,
  type AssistantMessageEventStream,
  type Message as PiMessage,
  type Model as PiModel,
  type TextContent,
  type ThinkingContent,
  type ToolCall as PiToolCall,
  type ToolResultMessage as PiToolResultMessage,
  type Usage as PiUsage,
} from '@earendil-works/pi-ai'
import { Type } from 'typebox'

/** One successful DSH assistant attempt handed back to the Pi control loop. */
export interface PiAssistantAttempt {
  readonly chunks: AsyncIterable<StreamChunk>
  readonly provider: string
  readonly model: string
  /** Build a fresh attempt for a DSH-owned request retry. */
  readonly retry: () => Promise<PiAssistantAttempt>
}

/** One DSH-owned tool batch requested by Pi. */
export interface PiToolBatchInput {
  readonly calls: readonly ToolCallBlock[]
  readonly signal: AbortSignal
}

interface OriginalPiToolCall extends PiToolCall {
  readonly rawArguments: string
}

/** Hooks that keep DSH authoritative while Pi selects continuation. */
export interface PiControlHooks {
  readonly assistant: () => Promise<PiAssistantAttempt>
  readonly tools: (input: PiToolBatchInput) => Promise<ExternalToolBatchResult>
  readonly onStepStart: () => Promise<void>
  readonly needsNextStep: () => boolean
  readonly onStepDecision: () => Promise<void>
  readonly hasSteering: () => boolean
}

/** Pi's result for one DSH turn. */
export interface PiControlResult {
  readonly reason: Extract<FinishReason, { kind: 'stop' | 'max-tokens' }>
  readonly steps: number
}

/** Convert DSH text-bearing content to Pi's provider-neutral content. */
function toPiContent(blocks: readonly ContentBlock[]): (TextContent | ThinkingContent | PiToolCall)[] {
  return blocks.flatMap((block): (TextContent | ThinkingContent | PiToolCall)[] => {
    switch (block.type) {
      case 'text': return [{ type: 'text', text: block.text }]
      case 'reasoning': return [{ type: 'thinking', thinking: block.text }]
      case 'tool-call': return [{
        type: 'toolCall',
        id: block.id,
        name: block.name,
        arguments: parseArguments(block.arguments),
      }]
      case 'tool-result': return []
      case 'image': return [{ type: 'text', text: '[image attachment retained by DSH]' }]
      default: return []
    }
  })
}

function parseArguments(raw: string): Record<string, unknown> {
  try {
    const value: unknown = raw.length === 0 ? {} : JSON.parse(raw)
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? value as Record<string, unknown>
      : { value }
  } catch {
    return { value: raw }
  }
}

/** Convert durable DSH history to Pi's private continuation ledger. */
export function toPiMessages(messages: readonly Message[]): PiMessage[] {
  const names = new Map<string, string>()
  const output: PiMessage[] = []
  for (const message of messages) {
    if (message.role === 'assistant') {
      for (const block of message.content) {
        if (block.type === 'tool-call') names.set(block.id, block.name)
      }
      output.push({
        role: 'assistant',
        content: toPiContent(message.content),
        api: 'dsh',
        provider: message.source.kind === 'model' ? message.source.provider : 'dsh',
        model: message.source.kind === 'model' ? message.source.model : 'dsh',
        usage: emptyPiUsage(),
        stopReason: message.content.some(block => block.type === 'tool-call') ? 'toolUse' : 'stop',
        timestamp: 0,
      })
      continue
    }
    const regular = message.content.filter(block => block.type !== 'tool-result')
    if (regular.length > 0) {
      output.push({
        role: 'user',
        content: toPiText(regular),
        timestamp: 0,
      })
    }
    for (const block of message.content) {
      if (block.type !== 'tool-result') continue
      output.push({
        role: 'toolResult',
        toolCallId: block.toolCallId,
        toolName: names.get(block.toolCallId) ?? 'unknown',
        content: [{ type: 'text', text: toPiText(block.content) || '(no output)' }],
        isError: block.isError ?? false,
        timestamp: 0,
      })
    }
  }
  return output
}

function toPiText(blocks: readonly ContentBlock[]): string {
  return blocks.map((block) => {
    switch (block.type) {
      case 'text':
      case 'reasoning': return block.text
      case 'image': return '[image attachment retained by DSH]'
      case 'tool-result': return toPiText(block.content)
      case 'tool-call': return ''
      default: return ''
    }
  }).join('')
}

/** Convert a committed DSH tool outcome into Pi's private result artifact. */
export function toPiToolResult(
  call: ToolCallBlock,
  content: readonly ContentBlock[],
  isError: boolean,
): PiToolResultMessage {
  return {
    role: 'toolResult',
    toolCallId: call.id,
    toolName: call.name,
    content: [{ type: 'text', text: toPiText(content) || '(no output)' }],
    isError,
    timestamp: Date.now(),
  }
}

function emptyPiUsage(): PiUsage {
  return {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  }
}

function toPiUsage(usage: TokenUsage | undefined): PiUsage {
  return {
    input: usage?.inputTokens ?? 0,
    output: usage?.outputTokens ?? 0,
    cacheRead: usage?.cacheReadTokens ?? 0,
    cacheWrite: usage?.cacheWriteTokens ?? 0,
    totalTokens: (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0),
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  }
}

function piModel(provider: string, model: string): PiModel<string> {
  return {
    id: model,
    name: model,
    api: 'dsh',
    provider,
    baseUrl: 'dsh://llm',
    reasoning: true,
    input: ['text', 'image'],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: Number.MAX_SAFE_INTEGER,
    maxTokens: Number.MAX_SAFE_INTEGER,
  }
}

function piTools(tools: readonly ToolSchema[]): AgentTool[] {
  return tools.map(tool => ({
    name: tool.name,
    label: tool.name,
    description: tool.description,
    parameters: Type.Unsafe(tool.parameters),
    execute: () => Promise.reject(new Error('DSH external tool-batch hook was not installed')),
  }))
}

function blockOf(chunk: Extract<StreamChunk, { type: 'block-end' }>): TextContent | ThinkingContent | OriginalPiToolCall | undefined {
  const { block } = chunk
  switch (block.type) {
    case 'text': return { type: 'text', text: block.text }
    case 'reasoning': return { type: 'thinking', thinking: block.text }
    case 'tool-call': return {
      type: 'toolCall',
      id: block.id,
      name: block.name,
      arguments: parseArguments(block.arguments),
      rawArguments: block.arguments,
    } as OriginalPiToolCall
    default: return
  }
}

/** Build a Pi assistant stream from the DSH stream without changing durable ownership. */
async function dshAssistantStream(initial: PiAssistantAttempt): Promise<AssistantMessageEventStream> {
  let attempt = initial
  while (true) {
    const stream = createAssistantMessageEventStream()
    const partial: PiAssistantMessage = {
      role: 'assistant',
      content: [],
      api: 'dsh',
      provider: attempt.provider,
      model: attempt.model,
      usage: emptyPiUsage(),
      stopReason: 'stop',
      timestamp: Date.now(),
    }
    stream.push({ type: 'start', partial: { ...partial } })
    let usage: TokenUsage | undefined
    let finish: FinishReason = { kind: 'stop' }
    let terminal = false
    let contentIndex = 0
    for await (const chunk of attempt.chunks) {
      if (chunk.type === 'usage') {
        usage = chunk.usage
        continue
      }
      if (chunk.type === 'finish') {
        finish = chunk.reason
        terminal = true
        continue
      }
      if (chunk.type !== 'block-end') continue
      const block = blockOf(chunk)
      if (block === undefined) continue
      partial.content.push(block)
      switch (block.type) {
        case 'text':
          stream.push({ type: 'text_start', contentIndex, partial: { ...partial } })
          stream.push({ type: 'text_end', contentIndex, content: block.text, partial: { ...partial } })
          break
        case 'thinking':
          stream.push({ type: 'thinking_start', contentIndex, partial: { ...partial } })
          stream.push({ type: 'thinking_end', contentIndex, content: block.thinking, partial: { ...partial } })
          break
        case 'toolCall':
          stream.push({ type: 'toolcall_start', contentIndex, partial: { ...partial } })
          stream.push({ type: 'toolcall_end', contentIndex, toolCall: block, partial: { ...partial } })
          break
      }
      contentIndex++
    }
    if (!terminal) {
      finish = { kind: 'error', failure: { message: 'DSH stream ended without a terminal chunk', code: 'STREAM_CLOSED' } }
    }
    if ((finish.kind === 'error' || finish.kind === 'aborted') && finish.failure.code === 'DSH_RETRY') {
      attempt = await attempt.retry()
      continue
    }
    const message: PiAssistantMessage = {
      ...partial,
      usage: toPiUsage(usage),
      stopReason: finish.kind === 'tool-calls' ? 'toolUse'
        : finish.kind === 'max-tokens' ? 'length'
          : finish.kind === 'aborted' ? 'aborted'
            : finish.kind === 'error' ? 'error'
              : 'stop',
      ...(finish.kind === 'error' || finish.kind === 'aborted'
        ? { errorMessage: finish.failure.message }
        : {}),
    }
    if (message.stopReason === 'error' || message.stopReason === 'aborted') {
      stream.push({ type: 'error', reason: message.stopReason, error: message })
    } else {
      const doneReason = message.stopReason === 'pending' ? 'stop' : message.stopReason
      stream.push({ type: 'done', reason: doneReason, message })
    }
    return stream
  }
}

/** Run Pi's control loop over DSH-owned request, tool, and persistence hooks. */
export async function runPiControl(
  system: string,
  messages: readonly Message[],
  tools: readonly ToolSchema[],
  signal: AbortSignal,
  hooks: PiControlHooks,
): Promise<PiControlResult> {
  let activeAttempt = await hooks.assistant()
  const first = activeAttempt
  const streamFn: StreamFn = () => dshAssistantStream(activeAttempt)
  const config: AgentLoopConfig = {
    model: piModel(first.provider, first.model),
    convertToLlm: (privateMessages: AgentMessage[]) => privateMessages as PiMessage[],
    executeToolBatch: async ({ toolCalls, signal: toolSignal }) => hooks.tools({
      calls: toolCalls.map(call => ({
        type: 'tool-call',
        id: ToolCallId(call.id),
        name: call.name,
        arguments: 'rawArguments' in call && typeof call.rawArguments === 'string'
          ? call.rawArguments
          : JSON.stringify(call.arguments),
      })),
      signal: toolSignal ?? signal,
    }),
    shouldStopAfterTurn: async ({ toolResults }) => {
      await hooks.onStepDecision()
      terminal.continue = hooks.needsNextStep()
      return toolResults.length === 0 && !terminal.continue
    },
    shouldContinueAfterTurn: async () => terminal.continue,
    prepareNextTurn: async () => {
      if (!terminal.hadToolResults && !hooks.needsNextStep()) return
      if (terminal.hadToolResults || hooks.needsNextStep()) await hooks.onStepStart()
      activeAttempt = await hooks.assistant()
      return { model: piModel(activeAttempt.provider, activeAttempt.model) }
    },
  }
  const terminal = {
    stopReason: 'stop' as PiAssistantMessage['stopReason'],
    steps: 0,
    hadToolResults: false,
    continue: false,
  }
  await runAgentLoop(
    [],
    { systemPrompt: system, messages: toPiMessages(messages), tools: piTools(tools) },
    config,
    async (event: AgentEvent) => {
      if (event.type === 'turn_end') {
        terminal.steps++
        terminal.hadToolResults = event.toolResults.length > 0
        terminal.stopReason = event.message.role === 'assistant' ? event.message.stopReason : 'stop'
      }
    },
    signal,
    streamFn,
  )
  return {
    reason: terminal.stopReason === 'length' ? { kind: 'max-tokens' } : { kind: 'stop' },
    steps: terminal.steps,
  }
}
