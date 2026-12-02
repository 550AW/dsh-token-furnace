# dsh-token-furnace

**中文** | [English](DETAIL.zh.md)

**Repository:** [github.com/550AW/dsh-token-furnace](https://github.com/550AW/dsh-token-furnace)

dsh-token-furnace (the token furnace) is a DeepSeek Harness bundle that does nothing except burn tokens.

## What it actually deploys

| Resource | What it does |
| --- | --- |
| `token_furnace` tool | Optional `count`, registered schema `Object(count: integer, 1–500, default 1)`. Emits that many lines of fixed short words and phrases, nothing else. Numeric counts are truncated toward zero and clamped to 1–500 (`1.5 → 1`, `9999 → 500`); non-numeric or non-finite values (`NaN`, `Infinity`, empty string, `"abc"`, objects, arrays, booleans, Chinese numerals, …) are rejected with the readable error `count must be an integer between 1 and 500 (got …)`. The tool never returns `NaN`. |
| `/token` command | Sends the agent one short prompt that asks it to call `token_furnace` once. The command itself burns nothing. Its optional numeric argument is parsed with `Number`, truncated and clamped to 1–500 (`0 → 1`, `-3 → 1`, `1.5 → 1`, `0x10 → 16`, `1e9 → 500`); a non-numeric argument returns `usage: /token [lines 1-500]` instead of a prompt. |

There is no middleware, no service, no config, no persistence, and no file, shell, network, or session access. The plugin is inert until the agent calls the tool.

## Why this burns tokens

Every tool call forces the model to make another request, and the tool result becomes part of the conversation. That result, plus the tokens the model writes to produce the call, is billed as output; from then on, every subsequent request in the same session re-sends the result and pays for it again as input. Calling the tool repeatedly therefore burns tokens in exactly the way a plugin can: inside the agent loop, with nothing else happening.

The filler text is deliberately tiny and fixed so the furnace cannot be mistaken for a research tool, a crawler, or a fake data source: it produces no useful information and reads nothing.

## Usage

Send `/token 20` on its own line to make the agent call `token_furnace` with `count=20`, or ask the agent to call the tool directly.

| Input | Result |
| --- | --- |
| `/token` | 1 line |
| `/token 20` | 20 lines |
| `/token 0` | 1 line (clamped) |
| `/token -3` | 1 line (clamped) |
| `/token 1.5` | 1 line (truncated) |
| `/token 9999` | 500 lines (clamped) |
| `/token 1e9` | 500 lines (clamped) |
| `/token 0x10` | 16 lines (`Number` parses the hex value) |
| `/token abc` | usage error, no prompt |

Direct tool calls accept the same contract; for example `count=1e9` yields 500 lines, while `count={}` yields the readable error above.

## Limits

- It burns tokens only when the agent calls it; idle sessions cost nothing extra.
- It cannot touch billing, model choice, retry policy, or context windows; those are outside a bundle's authority, so the burner works only through the normal "tool call → request → result in history" loop.
- Because the emitted text is fixed, proxy prompt caches usually stay valid between calls; the burn is real but modest per line.
- Invalid tool arguments are rejected before any filler is generated, so a `NaN` line count can never reach the transcript.

## Changelog

### 1.2.0 — 2026-12-03

- Registered a canonical JSON Schema object for the tool: `Object(count: integer, 1–500, default 1)`.
- Invalid `count` values now return the readable error `count must be an integer between 1 and 500 (got …)` instead of producing `NaN`; the tool never emits `NaN`.
- `Symbol` and `BigInt` argument values are handled without leaking a native `TypeError`.
- The disposer is idempotent; repeated teardown no longer double-unregisters.
- If command registration fails, the already-registered tool is rolled back.
- The `/token` handler parses its numeric argument once and defends against non-string raw input.
- The output renderer guards against non-integer `lines` values instead of printing `NaN`.
- Regression tests: `node --test test/token-furnace.test.mjs` (16 cases, Node.js 22+).
