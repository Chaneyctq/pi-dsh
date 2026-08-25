# DeepSeek Harness

[English](README.md) | 中文

`pi-dsh` 是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的社区 Fork。它保留 DSH 的 Web 与 CLI 体验、Cordis 插件架构、会话、工具、策略、模式、子代理、Goals、Jobs、Workflows、ACP 和 SDK 协议，同时以 [Pi Agent Core](https://github.com/earendil-works/pi) 负责 assistant 与工具续行。

DSH 仍是模型请求构建与流式响应、持久化会话事件、工具权限与调度、取消、压缩、插件和产品协议的权威来源。Pi Agent Core 私有地运行在 `@deepseek-ai/dsh-agent-loop` 内部；没有切回 DSH 原具体循环的运行时开关。

项目采用**一切皆插件**的架构，并由 [Cordis](https://github.com/cordiverse/cordis) 驱动，其设计参见论文 [_A Programming Paradigm for Spatiotemporal Composability_](https://github.com/cordiverse/paper)。

## 开发者预览

DeepSeek Harness 目前处于 _开发者预览_ 阶段，正在快速迭代。**未来将出现破坏兼容性的变更。**

<a id="run"></a>

## 运行

<a id="run-from-source"></a>

### 从源码运行

安装 Node.js `^22.19` 或 `>=24` 及 pnpm，然后克隆本仓库：

```sh
git clone https://github.com/Chaneyctq/pi-dsh.git
cd pi-dsh
pnpm install
pnpm run build
DSH_HOME=/tmp/pi-dsh pnpm dsh web --port 43121 --no-open
```

打开 <http://127.0.0.1:43121>。`pnpm run build` 会准备 Host、前端和 Client plugin 产物；`pnpm dsh web` 直接提供这些产物，不会重新构建。

### 与 Desktop DSH 同时运行

当 DeepSeek Harness Desktop 已在 `43120` 运行时，请使用独立的 `DSH_HOME` 和端口：

```sh
DSH_HOME=/tmp/pi-dsh pnpm dsh web --port 43121 --no-open
```

使用 Web UI 时保持该终端打开；按 `Ctrl+C` 停止服务。隔离的 home 能避免源码 profile 及其插件修改 Desktop 应用的 profile。源码启动器会启用 Node 的 ESM internals，以便 Cordis 解析相对于 profile 的插件依赖。

### 安装插件

通过隔离 profile 管理插件：

```sh
DSH_HOME=/tmp/pi-dsh pnpm dsh plugin --profile web add <package-or-git-spec>
```

当包在 manifest 中声明 `dsh.bundle` 时，它会成为 profile 层。普通库依赖可以安装，但不会作为 profile 插件激活。

## 社区与支持

- 欢迎通过 [GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions) 提交反馈或 bug 报告。
- 为你的插件仓库添加 [`dsh-plugin`](https://github.com/topics/dsh-plugin) 话题，便于被发现。
- 欢迎加入 DeepSeek Harness 企微群：扫码添加企微小助手并填写入群问卷，完成后小助手会邀请你入群。

<table>
  <thead>
    <tr>
      <th align="center">企微小助手</th>
      <th align="center">入群问卷</th>
      <th align="center">微信公众号</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center"><img src="https://cdn.deepseek.com/harness/readme/community-wecom-assistant.png" alt="DeepSeek Harness 企微小助手二维码" width="180" height="180"></td>
      <td align="center"><a href="https://trtgsjkv6r.feishu.cn/share/base/form/shrcnIt5twSVdLGD52KJBckGCgg"><img src="https://cdn.deepseek.com/harness/readme/community-wecom-survey.png" alt="DeepSeek Harness 入群问卷二维码" width="180" height="180"></a></td>
      <td align="center"><img src="https://cdn.deepseek.com/harness/readme/community-wechat-official-account.png" alt="DeepSeek Harness 团队微信公众号二维码" width="180" height="180"></td>
    </tr>
  </tbody>
</table>

## 参与贡献

参见 [CONTRIBUTING.md](CONTRIBUTING.zh.md)。

## 开发

请先阅读[开发指南](docs/development.zh.md)与[架构文档](docs/architecture.zh.md)。

面向 agent：请遵循 [AGENTS.md](AGENTS.md)。

## 许可证

[MIT](LICENSE)

第三方依赖及其许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
