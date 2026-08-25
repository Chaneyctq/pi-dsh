# DeepSeek Harness

English | [中文](README.zh.md)

`pi-dsh` is a community fork of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). It keeps DSH's Web and CLI experience, Cordis plugin architecture, sessions, tools, policies, modes, subagents, goals, jobs, workflows, ACP, and SDK protocols while using [Pi Agent Core](https://github.com/earendil-works/pi) for assistant and tool continuation.

DSH remains the authority for model request construction and streaming, durable session events, tool permission and scheduling, cancellation, compaction, plugins, and product protocols. Pi Agent Core runs privately inside `@deepseek-ai/dsh-agent-loop`; there is no runtime switch back to DSH's former concrete loop.

The project uses an architecture where **everything is a plugin**, powered by [Cordis](https://github.com/cordiverse/cordis), whose design is described in [_A Programming Paradigm for Spatiotemporal Composability_](https://github.com/cordiverse/paper).

## Developer preview

DeepSeek Harness is currently in _developer preview_ and is iterating rapidly. **THERE WILL BE COMPATIBILITY-BREAKING CHANGES.**

## Run

### Run from source

Install Node.js `^22.19` or `>=24` and pnpm, then clone this repository:

```sh
git clone https://github.com/Chaneyctq/pi-dsh.git
cd pi-dsh
pnpm install
pnpm run build
DSH_HOME=/tmp/pi-dsh pnpm dsh web --port 43121 --no-open
```

Open <http://127.0.0.1:43121>. `pnpm run build` prepares the host, frontend, and client-plugin artifacts; `pnpm dsh web` serves those artifacts without rebuilding.

### Run alongside Desktop DSH

Use a separate `DSH_HOME` and port when DeepSeek Harness Desktop is already running on `43120`:

```sh
DSH_HOME=/tmp/pi-dsh pnpm dsh web --port 43121 --no-open
```

Keep that terminal open while using the Web UI; press `Ctrl+C` to stop it. The isolated home prevents the source profile and its plugins from modifying the Desktop application's profile. The source launcher enables Node's ESM internals so Cordis can resolve profile-relative plugin dependencies.

### Install plugins

Manage plugins through the isolated profile:

```sh
DSH_HOME=/tmp/pi-dsh pnpm dsh plugin --profile web add <package-or-git-spec>
```

A package becomes a profile layer when it declares `dsh.bundle` in its manifest. Ordinary library dependencies can be installed but are not activated as profile plugins.

## Community and support

- Feel free to submit feedback or bug reports through [GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions).
- Add the [`dsh-plugin`](https://github.com/topics/dsh-plugin) topic to your plugin repository for discoverability.
- Join <a href="https://discord.gg/Ycq5dCaS4">DeepSeek Harness Discord community</a>.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Development

Start with the [development guide](docs/development.md) and [architecture documentation](docs/architecture.md).

For agents, follow [AGENTS.md](AGENTS.md).

## License

[MIT](LICENSE)

Third-party dependencies and their licenses are disclosed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
