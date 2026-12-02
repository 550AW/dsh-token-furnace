# dsh-token-furnace

**中文** | [English](DETAIL.md)

**仓库：** [github.com/550AW/dsh-token-furnace](https://github.com/550AW/dsh-token-furnace)

dsh-token-furnace（烧 Token 火炉）是一个只做一件事的 DeepSeek Harness bundle：烧 Token。

## 它到底装了什么

| 资源 | 作用 |
| --- | --- |
| `token_furnace` 工具 | 可选 `count`，注册给模型的 schema 为 `Object(count: integer, 1–500, default 1)`。吐出对应行数的固定短词短句，除此之外什么都不做。数值会被向零截断并限制在 1–500（`1.5 → 1`、`9999 → 500`）；不是数字或有限数值的输入（`NaN`、`Infinity`、空串、`"abc"`、对象、数组、布尔、中文数字等）会返回可读错误 `count must be an integer between 1 and 500 (got …)`，绝不产生 `NaN`。 |
| `/token` 命令 | 给 Agent 发一句很短的提示，让它调一次 `token_furnace`。命令本身不烧 Token。可选数字参数用 `Number` 解析后截断并限制在 1–500（`0 → 1`、`-3 → 1`、`1.5 → 1`、`0x10 → 16`、`1e9 → 500`）；非数字参数返回 `usage: /token [lines 1-500]`，不会发出提示。 |

没有中间件、没有服务、没有配置、没有持久化，也不读写文件、不执行命令、不访问网络、不碰会话。Agent 不调用它时，它完全闲置。

## 为什么这样能烧 Token

每一次工具调用都会逼模型再发一次请求，而工具结果会留在对话里。结果本身，加上模型为发出这次调用而产生的 Token，都按输出计费；从那一刻起，同一会话里后续的每一次请求都会重新发送这段结果，再按输入付一次钱。反复调用这个工具，就是在 Agent 循环内部、除此之外什么都不发生时把 Token 烧掉——这是插件能够够得着的烧法。

填充文本被刻意做得极小且固定，这样它不可能被误当成检索工具、爬虫或假数据源：它不产出任何有用信息，也不读取任何东西。

## 用法

单独一行发送 `/token 20`，让 Agent 以 `count=20` 调一次 `token_furnace`；也可以直接让 Agent 调用该工具。

| 输入 | 结果 |
| --- | --- |
| `/token` | 1 行 |
| `/token 20` | 20 行 |
| `/token 0` | 1 行（截到下限） |
| `/token -3` | 1 行（截到下限） |
| `/token 1.5` | 1 行（截断） |
| `/token 9999` | 500 行（截到上限） |
| `/token 1e9` | 500 行（截到上限） |
| `/token 0x10` | 16 行（`Number` 按十六进制解析） |
| `/token abc` | 用法错误，不发出提示 |

直接调用工具遵循同样的契约；例如 `count=1e9` 得到 500 行，`count={}` 得到上面的可读错误。

## 限制

- 只有 Agent 主动调用时才会烧 Token；会话闲置时不会多花任何钱。
- 它够不到计费、模型选择、重试策略和上下文窗口——这些都不在 bundle 的权限范围内，所以只能靠"工具调用 → 新请求 → 结果进入历史"这个常规循环来烧。
- 因为吐出的文本是固定的，代理层的 prompt 缓存通常仍然有效，所以每次调用烧得真实但不多。
- 非法的工具参数会在生成任何填充文本之前被拒绝，`NaN` 行数不可能进入对话记录。

## 变更记录

### 1.2.0 — 2026-12-03

- 为工具注册了规范的 JSON Schema 对象：`Object(count: integer, 1–500, default 1)`。
- 非法 `count` 改为返回可读错误 `count must be an integer between 1 and 500 (got …)`，不再产生 `NaN`；工具绝不输出 `NaN`。
- `Symbol` 与 `BigInt` 参数值不再抛原生 `TypeError`。
- disposer 幂等，重复卸载不会重复 unregister。
- 命令注册失败时回滚已注册的工具。
- `/token` handler 只解析一次数字参数，并对非字符串 raw input 做防御。
- 输出 renderer 对非整数 `lines` 做保护，不再打印 `NaN`。
- 回归测试：`node --test test/token-furnace.test.mjs`（16 个用例，Node.js 22+）。
