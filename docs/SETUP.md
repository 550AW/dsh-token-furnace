# dsh-token-furnace

**Setup** · **Repository:** [github.com/550AW/dsh-token-furnace](https://github.com/550AW/dsh-token-furnace) · **Version:** 1.2.0

## Prerequisites

- DeepSeek Harness 1.x with the plugin manager available.
- Node.js 22+ (only to run DSH itself and the test suite; this plugin has no build step and no dependencies).
- No API keys are read by the plugin. Costs are incurred through your normal DSH model route.

## Install

Two options; neither requires `npm install` or a build step.

### Option A: From GitHub (recommended)

The source of this directory is published at https://github.com/550AW/dsh-token-furnace. Clone it, or download the release archive `dsh-token-furnace-1.2.0.zip` and unzip it:

```bash
git clone https://github.com/550AW/dsh-token-furnace
```

Then, in a DSH session, ask the agent to install the bundle at that local checkout (or unzipped release directory), for example:

> install the bundle at `D:\path\to\dsh-token-furnace`

It calls `plugin_manager install_bundle`, which links the folder into the active profile and applies `cordis.patch.yml`.

### Option B: Existing local directory

If you already have the folder, point the plugin manager at `D:\path\to\dsh-token-furnace` — the same `plugin_manager install_bundle` call, with the same result.

## Verify

```text
/token
```

The command list should show `token`, and the agent's tool list should show
`token_furnace`.

## Test

The bundle ships a dependency-free regression suite:

```bash
node --test test/token-furnace.test.mjs
```

16 tests cover registration, the canonical tool schema, output shape, count
clamping/validation, command clamping/errors, disposer idempotence, registration
rollback, and locale metadata.

## Uninstall

Disable or remove the bundle `dsh-token-furnace` in the plugin manager. Nothing is
left behind.
