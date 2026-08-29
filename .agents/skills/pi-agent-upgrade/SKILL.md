---
name: pi-agent-upgrade
description: Use this project skill whenever the user asks to upgrade, update, bump, refresh, or move Pi Agent Core, Pi AI, or the Pi kernel in deepseek-harness/pi-dsh, including requests such as “升级 Pi 内核”, “update Pi”, “use the latest Pi release”, or “把 Pi 升级到当前版本”. It preserves DSH as the authoritative shell, adapts the version-bound Pi patch, validates the lockfile and runtime, and reports publish readiness without silently pushing or enabling real-API E2E.
---

# Upgrade the Pi kernel inside DSH

Treat Pi as a private implementation dependency inside the DSH shell. The DSH loop remains authoritative for requests, retries, durable session events, tool-batch scheduling, cancellation, compaction, subagents, goals, jobs, workflows, ACP, and SDK protocols. Never replace the Pi patch with an unpatched upstream package merely to make installation pass.

## Scope and safety

- Work from the repository root and determine it with `pwd`; do not infer it from the installed application checkout.
- Read the relevant files before editing them. Use the repository file tools for text files and preserve unrelated worktree changes.
- Do not reset, clean, stash, or stage unrelated changes.
- Do not enable or run the real-API E2E workflow automatically. This project deliberately keeps that workflow disabled because it requires `DEEPSEEK_API_KEY`; use focused keyless tests instead. Run real-provider validation only when the user explicitly requests it and the required secret is available.
- Do not commit or push unless the user explicitly asks. If asked to publish, stage only the Pi-upgrade files, run the pre-push checks skill, commit, push to the verified target remote, and verify the remote head.
- Do not assume that “latest” means an arbitrary Git tag. Check the published npm `latest` version and use that release unless the user specifies another target.

## 1. Establish the target and worktree

Run:

```sh
pwd
git status --short --branch
pnpm view @earendil-works/pi-agent-core version
pnpm view @earendil-works/pi-ai version
```

Record the requested target version and the current versions from:

- `packages/core/agent-loop/package.json`
- `packages/llm/llm-pi-ai/package.json`
- `pnpm-workspace.yaml`
- `pnpm-lock.yaml`
- `patches/@earendil-works__pi-agent-core@<version>.patch`

If the worktree contains unrelated edits, make an explicit list and keep it out of the upgrade commit.

## 2. Inspect upstream package changes before editing

Obtain the target package artifacts without modifying the repository, for example with `npm pack` into `/tmp`. Inspect:

- `@earendil-works/pi-agent-core/dist/agent-loop.js`
- `@earendil-works/pi-agent-core/dist/types.d.ts`
- both target `package.json` files
- Pi AI declarations that changed unions or compatibility fields

Compare the target loop with the currently installed version. Confirm that the DSH patch still has the required three behaviors:

1. `executeToolBatch` delegates the entire assistant tool-call batch to DSH.
2. DSH stop decisions run before Pi prepares another provider request.
3. `shouldContinueAfterTurn` can force a provider continuation without model-visible content.

If upstream context changed, generate a canonical unified diff from the target artifact and its patched copy. Use accurate Git blob hashes and complete hunk context; pnpm rejects malformed patch hunks with `ERR_PNPM_INVALID_PATCH`.

## 3. Update manifests and the patch

Update the exact published version in:

- `packages/core/agent-loop/package.json` for `pi-agent-core`, `pi-ai`, and the compatible `typebox` version.
- `packages/llm/llm-pi-ai/package.json` for its Pi AI range.
- `pnpm-workspace.yaml` for `minimumReleaseAgeExclude` and the versioned `patchedDependencies` entry.
- Replace the old versioned Pi Agent Core patch with `patches/@earendil-works__pi-agent-core@<target>.patch`.

Include new direct or transitive runtime dependencies introduced by the target release, such as Pi telemetry, through normal pnpm resolution. Update `THIRD_PARTY_NOTICES.md` when the generator or patch disclosure requires it. Update package README/JSDoc only when the upgrade changes a documented public behavior or configuration field.

Do not add compatibility shims without an observed consumer. If Pi adds a new type-union member, make DSH's switch exhaustive and give the member an explicit safe classification. If upstream catalog metadata changes a wire field or advertised reasoning level, update the owning behavior test to describe the new published catalog rather than silently forcing stale upstream behavior.

## 4. Resolve and validate installation

Regenerate and apply the lockfile:

```sh
pnpm install --lockfile-only
pnpm install --frozen-lockfile
```

The frozen install must apply the new patch successfully. If it reports an invalid patch, stop and repair the canonical patch; never remove the patch mapping to bypass the error. Prefer an offline frozen install as a final reproducibility check when the packages are already cached:

```sh
pnpm install --frozen-lockfile --offline
```

Check that stale target-version references are gone:

```sh
grep -R "@earendil-works/pi-\|pi-agent-core@" -- \
  packages/core/agent-loop packages/llm/llm-pi-ai pnpm-workspace.yaml pnpm-lock.yaml patches THIRD_PARTY_NOTICES.md
```

Use the repository grep tool when operating through the agent interface; the command above is a shell reference only.

## 5. Run focused evidence

Run the owning tests for both the agent loop and Pi AI adapter. The usual focused set is:

```sh
pnpm exec vitest run \
  packages/core/agent-loop/tests/loop.spec.ts \
  packages/core/agent-loop/tests/tool-calls.spec.ts \
  packages/core/agent-loop/tests/request-error.spec.ts \
  packages/core/agent-loop/tests/request-reconstruction.spec.ts \
  packages/llm/llm-pi-ai/tests/adapter.spec.ts
```

Then typecheck the affected packages:

```sh
pnpm exec tsc -p packages/core/agent-loop/tsconfig.json --noEmit
pnpm exec tsc -p packages/llm/llm-pi-ai/tsconfig.json --noEmit
```

Because the dependency manifests and built runtime are affected, build the host artifacts:

```sh
pnpm run build:lib:host
```

A failing focused check is a blocker. Diagnose and fix it before reporting readiness. Do not weaken assertions or skip the DSH patch to accommodate an upstream change.

## 6. Review and report

Before declaring success, inspect:

```sh
git diff --check
git status --short
git diff --stat
```

Report:

- target Pi Agent Core and Pi AI versions;
- whether the patch was rebased or unchanged;
- lockfile/install result;
- focused test, typecheck, and build results;
- any upstream behavior changes, such as catalog reasoning levels or wire field names;
- whether the worktree contains unrelated changes;
- whether the result is ready to commit or publish.

A successful upgrade is not automatically a publish authorization. Publishing requires a separate explicit user request.

## Optional real-API validation

Only when explicitly requested, verify that the target repository and workflow are identified correctly, ensure the secret exists without printing it, and run the E2E workflow manually. Keep the workflow disabled afterward if that is the project policy. A missing secret is an environment configuration issue, not evidence that the Pi integration failed.
