# dsh-token-furnace

> 🕳️ 一个什么都不干、专门烧 Token 的 DeepSeek Harness 插件。

<p align="center">
  <img src="icon.svg" width="72" alt="token furnace">
</p>

**中文** | [English](README.md)

**仓库：** [github.com/550AW/dsh-token-furnace](https://github.com/550AW/dsh-token-furnace) · **版本：** 1.2.0

## 这是什么

DeepSeek Harness（DSH）是一个插件驱动的 Agent 框架，插件可以加工具、加斜杠命令、加界面，想加什么加什么。这个插件加的是一个钱包上的洞。

它只注册两样东西：

| 资源 | 作用 |
| --- | --- |
| `token_furnace` 工具 | 注册给模型的 schema 为 `Object(count: integer, 1–500, default 1)`。返回对应行数的固定填充文本。数值会被向零截断并限制在 1–500（`1.5 → 1`、`9999 → 500`）；不是数字或整数字符串的输入（`NaN`、`Infinity`、空串、`"abc"`、对象、数组、布尔、中文数字等）会返回可读错误 `count must be an integer between 1 and 500 (got …)`，绝不产生 `NaN`。 |
| `/token` 斜杠命令 | 把 `/token 20` 变成一句提示，让 Agent 调一次上面那个工具。 |

就这些。不读文件、不开 shell、不联网、不改 prompt、不动会话状态。它不是在"模拟"烧 Token，是真的在烧。

## 为什么这样能烧 Token

每次工具调用都会逼模型再发一次请求：请求要把整段对话重新发一遍（输入 Token，计费），模型生成工具调用是输出 Token（计费），工具结果又会追加进历史——于是**同一会话里之后的每一次请求都要再为它付一次钱**。

```
你: /token 500
Agent: *调用 token_furnace*
工具:  lumen #1: STAR, stoked.  …（500 行）
Agent: "好了，烧了 500 行"           ← 以上内容已经永久进入上下文
你: *随便问点别的*
      → 那 500 行会再被发一遍、再被计费一遍，每一轮都是
```

填充文本是刻意固定且无用的：它不可能被误当成检索工具、爬虫或假数据源。它不读任何东西，也不产出任何你可能想要的成果。零信息，纯熵——这是"什么都不干却仍要花钱"的诚实下限。

## 为什么要叫它"废件"

因为它就是废的。废，就是它的功能。作为插件，它存在的合理性大致相当于潜艇上的纱窗，而它对此心知肚明。

## 安装

有两种安装方式，都不需要依赖、不需要构建。

### 方式 A：从 GitHub 安装（推荐）

本目录的源码发布在 [github.com/550AW/dsh-token-furnace](https://github.com/550AW/dsh-token-furnace)。克隆仓库，或下载 release 里的 `dsh-token-furnace-1.2.0.zip` 并解压：

```bash
git clone https://github.com/550AW/dsh-token-furnace
```

然后在 DSH 会话里告诉 Agent：

> 安装 `D:\path\to\dsh-token-furnace` 这个 bundle

Agent 会以该本地 checkout（或解压后的 release 目录）调用 `plugin_manager install_bundle`，把包链接进当前 profile 并应用 `cordis.patch.yml`。不需要 `npm install`，也没有构建步骤。

### 方式 B：已有的本地目录

如果你已经有这个目录，直接把 `D:\path\to\dsh-token-furnace` 指给插件管理器——同样是 `plugin_manager install_bundle`，结果一样。

### 验证

安装器返回 `application: "applied"` 即为成功。之后：

- 斜杠命令列表里出现 `/token`。
- Agent 的工具列表里能看到 `token_furnace`。

如果激活失败，看诊断信息——DSH 在加载时校验工具 schema，一处不合规就会拒绝整个插件。

## 用法

| 命令 | 效果 |
| --- | --- |
| `/token` | 烧 1 行 |
| `/token 20` | 烧 20 行 |
| `/token 0` | 截到 1 行 |
| `/token -3` | 截到 1 行 |
| `/token 1.5` | 截断为 1 行 |
| `/token 9999` | 截到 500 行 |
| `/token 1e9` | 截到 500 行 |
| `/token 0x10` | 16 行（`Number` 按十六进制解析） |
| `/token abc` | 用法错误 `usage: /token [lines 1-500]`，不会发出提示 |

也可以直接对 Agent 说"调 token_furnace"——工具独立于命令存在。直接调用工具遵循同样的契约：整数 `1–500`，默认 `1`，非法值返回可读错误，绝不产生 `NaN`。

## 测试

插件带一套零依赖回归测试，使用 Node 原生 test runner：

```bash
node --test test/token-furnace.test.mjs
```

16 个用例覆盖注册契约、规范 tool schema、输出结构、count 截断与校验、命令截断与错误、disposer 幂等、注册回滚与 locale 元数据。需要 Node.js 22+。

## 费用警告

**这个插件花真钱。** 它不是个假装报数字的演示存根，它产生真实的计费请求，并永久撑大上下文窗口。如果你用的是按量计费的 API Key，把行数调小，或者就当提前体验一下配额见底的感觉。

如果你想*统计*花销，用计费插件；如果你想*压测*压缩与缓存策略，注意这里的固定填充文本**通常一直命中缓存**，所以它故意是世界上最差的压力测试工具。如果你想*烧掉一张快过期的配额*，或者你只是觉得这件事好笑——恭喜，这是你今天装的最有用的无用之物。

## 文件

```
index.js                      整个插件（工具 + 命令）
cordis.patch.yml              bundle patch：插入插件行
package.json                  dsh.bundle.patch 指向 patch
locale/en.json                插件页文案（英文）
locale/zh.json                插件页文案（中文）
docs/DETAIL.md                更长的设计说明与变更记录
docs/DETAIL.zh.md
docs/SETUP.md                 安装说明
docs/SETUP.zh.md
test/token-furnace.test.mjs   零依赖回归测试
icon.svg                      一个着火的小炉子
```

## 卸载

在插件管理器里禁用或移除 `dsh-token-furnace`。没有残留状态、配置或数据文件——它从头到尾就没有。

## 许可证

MIT。请有节制地浪费。
