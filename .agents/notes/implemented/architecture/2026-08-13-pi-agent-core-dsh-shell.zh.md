# Agent Note: DSH agent 外壳中的 Pi Agent Core

[English](2026-08-13-pi-agent-core-dsh-shell.md) | 中文

Status: implemented

## Problem

具体的 DSH 循环原本自行负责模型与工具的续行控制。将这部分控制逻辑替换为 Pi Agent Core 时，也可能连带替换 DSH 的持久会话日志、工具策略与调度、请求重建、生命周期事件、插件和产品协议。Pi 的公开逐工具执行器无法保留这些义务，因为它会独立完成验证、调度、执行和工具结果合成。

## Decision

`@deepseek-ai/dsh-agent-loop` 使用 `@earendil-works/pi-agent-core` 作为内部 assistant／工具续行引擎。所有官方 profile 仍挂载同一个 DSH 插件，因此默认使用 Pi 支持的实现，不提供旧循环运行时开关。

DSH 继续负责 `Agent` 与 `AgentFactory`、Cordis 作用域与事件、轮次与步骤边界、inbox 准入、系统提示词组装、`agent/request`、已准备的 LLM 分发、请求重试、分片与消息持久化、请求重建、工具策略与调度、取消、压缩、模式、子代理和产品协议。Pi 接收由 `Session.deriveMessages()` 派生的私有记录和规范化的私有工具结果；两者都不是持久化或模型请求的权威来源。

固定版本的 pnpm 补丁为 Pi Agent Core 0.82.1 添加两个宿主回调。`executeToolBatch` 替换 Pi 的完整工具批次执行，使 DSH 可以运行有界／独占调度器，并返回按模型顺序排列的结果与单个终止决定。`shouldContinueAfterTurn` 允许宿主请求下一次提供方调用而不增加模型可见内容，从而保留 DSH steering 与 `agent/turn-stopping` 行为。补丁还会在准备下一次请求前评估 DSH 的停止决定。

DSH 流桥接器把已完成的 DSH 内容块和终止元数据转换为 Pi assistant 事件。提供方访问仍只通过 `ctx.llm.prepareCall()` 与 `PreparedLlmCall.stream()`。DSH 会先记录分片并提交 assistant 消息，Pi 才看到终止事件。重试动作留在 DSH 请求尝试内部，不会创建额外 Pi 轮次。

## Compatibility obligations

每次模型请求仍由持久会话与折叠后的请求 header 重建。DSH 工具执行继续保留原始参数、策略 waterfall、有界调度、独占屏障、按模型顺序提交的持久事件、附加上下文、合成取消结果以及 `concludesTurn`。不使用 Pi 的记录、提供方目录、工具钩子、会话、权限、压缩、UI 和扩展系统。

## Alternatives considered

**使用 Pi 的公开逐工具执行器。** 这会丢失 DSH 的批次调度器、策略顺序、原始参数持久化、附加上下文、Code Mode 限制以及单个批次级续行决定。

**采用 `pi-coding-agent`。** 它会与 DSH 在会话、工具、权限、压缩、扩展和 UI 上重复拥有权，使现有产品协议与插件组合不再权威。

**通过运行时开关保留旧循环。** 所有官方 profile 都应运行同一个实现。没有当前消费方需要该开关，而它会使生命周期和兼容路径翻倍。

**把 Pi Agent Core 源码 fork 到 DSH。** 小型固定版本包补丁能保留上游实现，并让新增宿主回调保持明确且可审计。

## Consequences

DSH 保留外部可观测的生命周期与会话语义，Pi 负责私有续行状态机。升级 Pi 时必须重新验证补丁，并在需要时重新基于新版本调整。补丁刻意保持很小，但在上游提供等价回调前，它仍是需要维护的兼容义务。聚焦的 agent-loop、调度器、重试和请求重建测试固定保留的行为；组装产品快照固定 Web、CLI、headless、ACP 和 SDK 投影。
