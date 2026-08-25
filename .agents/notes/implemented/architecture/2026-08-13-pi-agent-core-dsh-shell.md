# Agent Note: Pi Agent Core inside the DSH agent shell

English | [中文](2026-08-13-pi-agent-core-dsh-shell.zh.md)

Status: implemented

## Problem

The concrete DSH loop owned model/tool continuation itself. Replacing that control logic with Pi Agent Core risked also replacing DSH's durable session log, tool policy and scheduling, request reconstruction, lifecycle events, plugins, and product protocols. Pi's public per-tool executor cannot preserve those obligations because it validates, schedules, executes, and synthesizes tool results independently.

## Decision

`@deepseek-ai/dsh-agent-loop` uses `@earendil-works/pi-agent-core` as its internal assistant/tool continuation engine. Every official profile still mounts the same DSH plugin and therefore receives the Pi-backed implementation without a legacy runtime switch.

DSH remains authoritative for `Agent` and `AgentFactory`, Cordis scope and events, turn and step boundaries, inbox admission, system-prompt assembly, `agent/request`, prepared LLM dispatch, request retry, chunk and message durability, request reconstruction, tool policy and scheduling, cancellation, compaction, modes, subagents, and product protocols. Pi receives a private transcript derived from `Session.deriveMessages()` and private normalized tool results; neither becomes durable or model-request authority.

A pinned pnpm patch adds two host callbacks to Pi Agent Core 0.82.1. `executeToolBatch` replaces Pi's complete tool batch execution so DSH can run its bounded/exclusive scheduler and return model-order results plus one termination decision. `shouldContinueAfterTurn` permits a host-requested provider turn without adding model-visible content, which preserves DSH steering and `agent/turn-stopping` behavior. The patch also evaluates DSH's stop decision before preparing another request.

The DSH stream bridge converts completed DSH blocks and terminal metadata into Pi assistant events. Provider access still goes exclusively through `ctx.llm.prepareCall()` and `PreparedLlmCall.stream()`. DSH records chunks and commits the assistant message before Pi observes the terminal event. Retry actions stay inside the DSH request attempt and do not create an extra Pi turn.

## Compatibility obligations

Each model request is still reconstructed from the durable session plus the folded request header. DSH tool execution keeps raw arguments, policy waterfalls, bounded scheduling, exclusive barriers, model-order durable commits, additional context, synthetic cancellation results, and `concludesTurn`. Pi's transcript, provider catalog, tool hooks, sessions, permissions, compaction, UI, and extension system are not used.

## Alternatives considered

**Use Pi's public per-tool executor.** This loses DSH's batch scheduler, policy ordering, raw argument durability, additional context, Code Mode restrictions, and one batch-level continuation decision.

**Adopt `pi-coding-agent`.** It duplicates DSH ownership of sessions, tools, permissions, compaction, extensions, and UI, so the existing product protocols and plugin composition would no longer remain authoritative.

**Keep the previous loop behind a runtime switch.** All official profiles are intended to exercise one implementation. A switch would double lifecycle and compatibility paths without a current consumer.

**Fork Pi Agent Core source into DSH.** A narrow pinned package patch keeps the upstream implementation and makes the additional host callbacks explicit and auditable.

## Consequences

DSH keeps its externally observable lifecycle and session semantics while Pi owns the private continuation state machine. Updating Pi requires revalidating and, if necessary, rebasing the patch. The patch is deliberately small but remains a maintained compatibility obligation until equivalent upstream callbacks exist. Focused agent-loop, scheduler, retry, and request-reconstruction tests pin the preserved behavior; assembled product snapshots pin the Web, CLI, headless, ACP, and SDK projections.
