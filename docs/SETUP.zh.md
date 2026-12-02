# dsh-token-furnace

**安装说明** · **仓库：** [github.com/550AW/dsh-token-furnace](https://github.com/550AW/dsh-token-furnace) · **版本：** 1.2.0

## 前置条件

- 带插件管理器的 DeepSeek Harness 1.x。
- Node.js 22+（仅用于运行 DSH 本身和测试；本插件零依赖、零构建）。
- 插件不读取任何 API Key，费用走你平时用的 DSH 模型路由。

## 安装

两种方式，都不需要 `npm install`，也没有构建步骤。

### 方式 A：从 GitHub 安装（推荐）

本目录的源码发布在 https://github.com/550AW/dsh-token-furnace。克隆仓库，或下载 release 里的 `dsh-token-furnace-1.2.0.zip` 并解压：

```bash
git clone https://github.com/550AW/dsh-token-furnace
```

然后在 DSH 会话里让 Agent 以该本地 checkout（或解压后的 release 目录）安装这个 bundle，例如：

> 安装 `D:\path\to\dsh-token-furnace` 这个 bundle

它会调用 `plugin_manager install_bundle`，把目录链接进当前 profile 并应用 `cordis.patch.yml`。

### 方式 B：已有的本地目录

如果你已经有这个目录，直接把 `D:\path\to\dsh-token-furnace` 指给插件管理器——同样是 `plugin_manager install_bundle`，结果一样。

## 验证

```text
/token
```

命令列表里应出现 `token`，Agent 的工具列表里应出现 `token_furnace`。

## 测试

插件自带一套零依赖回归测试：

```bash
node --test test/token-furnace.test.mjs
```

16 个用例覆盖注册契约、规范 tool schema、输出结构、count 截断与校验、命令截断与错误、disposer 幂等、注册回滚与 locale 元数据。

## 卸载

在插件管理器里禁用或移除 `dsh-token-furnace`，不留任何残留。
