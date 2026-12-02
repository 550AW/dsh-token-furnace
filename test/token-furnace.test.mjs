// Regression tests for the token-furnace host plugin.
// Run with: node --test test/
// No third-party dependencies: node:test + node:assert only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import * as plugin from '../index.js'

/** Load one plugin instance against fresh mock registries. */
async function mount(overrides = {}) {
  const tools = []
  const commands = []
  const calls = { toolDispose: 0, commandDispose: 0, order: [] }
  const toolRegistry = {
    register(definition, options) {
      if (overrides.toolRegisterThrows) throw new Error('tool registry refused')
      tools.push({ definition, options })
      return () => { calls.toolDispose += 1; calls.order.push('tool') }
    },
  }
  const commandRegistry = {
    register(definition) {
      if (overrides.commandRegisterThrows) throw new Error('command registry refused')
      commands.push(definition)
      return () => { calls.commandDispose += 1; calls.order.push('command') }
    },
  }
  const ctx = {}
  if (!overrides.omitTools) ctx.tools = toolRegistry
  if (!overrides.omitCommands) ctx.commands = commandRegistry
  let dispose
  let applyError
  try {
    dispose = plugin.apply(ctx, {})
  } catch (error) {
    applyError = error
  }
  return { tools, commands, calls, dispose, applyError }
}

async function mounted() {
  const m = await mount()
  assert.equal(m.applyError, undefined)
  assert.equal(m.tools.length, 1)
  assert.equal(m.commands.length, 1)
  return { ...m, tool: m.tools[0].definition, command: m.commands[0] }
}

function invoke(tool, args) {
  return tool.execute(args, { callId: 'test', signal: new AbortController().signal, arguments: args })
}

function runCommand(command, rawInput) {
  return command.handler({
    commandId: 'cmd-1',
    agent: { id: 'test' },
    rawInput,
    attachments: [],
    signal: new AbortController().signal,
  })
}

test('registers exactly one tool and one command with the documented names', async () => {
  assert.equal(plugin.name, 'token-furnace')
  assert.ok(Array.isArray(plugin.inject) && plugin.inject.includes('tools') && plugin.inject.includes('commands'))
  const { tool, command } = await mounted()
  assert.equal(tool.name, 'token_furnace')
  assert.equal(typeof tool.execute, 'function')
  assert.equal(typeof tool.output.render, 'function')
  assert.equal(typeof tool.presentCall, 'function')
  assert.equal(command.name, 'token')
  assert.match(command.name, /^[a-z][a-z0-9_-]*$/u)
  assert.equal(typeof command.handler, 'function')
})

test('tool parameters are a canonical object JSON Schema (not a bare property map)', async () => {
  const { tool } = await mounted()
  const parameters = tool.parameters
  assert.equal(parameters.type, 'object')
  assert.equal(typeof parameters.properties, 'object')
  const count = parameters.properties.count
  assert.equal(count.type, 'integer')
  assert.equal(count.default, 1)
  assert.equal(typeof count.description, 'string')
  assert.match(count.description, /1-500/)
  assert.equal(typeof parameters.additionalProperties, 'boolean')
})

test('output schema is an object schema with the required fields', async () => {
  const { tool } = await mounted()
  const schema = tool.output.schema
  assert.equal(schema.type, 'object')
  assert.equal(schema.additionalProperties, false)
  assert.deepEqual(Object.keys(schema.properties).sort(), ['lines', 'note'])
  assert.equal(schema.properties.lines.type, 'integer')
  assert.equal(schema.properties.note.type, 'string')
  assert.deepEqual([...schema.required].sort(), ['lines', 'note'])
})

test('execute defaults to one line and returns the schema-shaped value', async () => {
  const { tool } = await mounted()
  const value = await tool.execute(undefined, {})
  assert.equal(value.lines, 1)
  assert.equal(value.note.split('\n').length, 1)
  assert.deepEqual(Object.keys(value).sort(), ['lines', 'note'])
})

test('execute clamps every finite count into 1..500', async () => {
  const { tool } = await mounted()
  for (const [input, expected] of [
    [undefined, 1], [0, 1], [-5, 1], [1.9, 1], [-0.5, 1], [1, 1],
    [499, 499], [500, 500], [501, 500], [1e9, 500], [Number.MAX_SAFE_INTEGER, 500],
  ]) {
    const value = await tool.execute(input === undefined ? undefined : { count: input }, {})
    assert.equal(value.lines, expected, `count=${String(input)}`)
    assert.equal(value.note.split('\n').length, expected, `note lines for count=${String(input)}`)
  }
})

test('execute caps huge counts instead of looping 1e9 times', async () => {
  const { tool } = await mounted()
  const started = performance.now()
  const value = await invoke(tool, { count: 1e9 })
  const elapsed = performance.now() - started
  assert.equal(value.lines, 500)
  assert.ok(value.note.length < 64 * 1024)
  assert.ok(elapsed < 2000, `took ${elapsed.toFixed(1)}ms`)
})

test('execute accepts decimal integer strings for lenient callers', async () => {
  const { tool } = await mounted()
  assert.equal((await invoke(tool, { count: '12' })).lines, 12)
})

test('execute rejects malformed counts instead of leaking NaN into output', async () => {
  const { tool } = await mounted()
  for (const bad of [NaN, Infinity, -Infinity, 'abc', '', '  ', {}, [1, 2], true, null, Symbol('x'), 10n]) {
    await assert.rejects(
      () => Promise.resolve(invoke(tool, { count: bad })),
      (error) => error instanceof Error && /count must be an integer/.test(error.message),
      `count=${String(bad)}`,
    )
  }
})

test('render emits one text part and never prints NaN', async () => {
  const { tool } = await mounted()
  const parts = tool.output.render({}, { lines: 2, note: 'a\nb' })
  assert.equal(parts.length, 1)
  assert.equal(parts[0].type, 'text')
  assert.equal(parts[0].text.split('\n').length, 3)
  const degraded = tool.output.render({}, { lines: Number.NaN, note: '' })
  assert.doesNotMatch(degraded[0].text, /NaN/)
})

test('/token with no argument asks for count=1', async () => {
  const { command } = await mounted()
  const result = await runCommand(command, '')
  assert.equal(result.kind, 'success')
  assert.match(result.text, /count=1/)
  const blank = await runCommand(command, '   ')
  assert.equal(blank.kind, 'success')
  assert.match(blank.text, /count=1/)
})

test('/token accepts valid counts and clamps out-of-range ones (documented)', async () => {
  const { command } = await mounted()
  for (const [raw, expected] of [
    ['5', 5], [' 7 ', 7], ['500', 500], ['501', 500], ['9999', 500],
    ['0', 1], ['-3', 1], ['1.5', 1], ['1e9', 500], ['0x10', 16],
  ]) {
    const result = await runCommand(command, raw)
    assert.equal(result.kind, 'success', `raw=${JSON.stringify(raw)}`)
    assert.match(result.text, new RegExp(`count=${expected}`), `raw=${JSON.stringify(raw)}`)
  }
})

test('/token returns the usage error for non-numeric arguments', async () => {
  const { command } = await mounted()
  for (const raw of ['abc', '1 2', 'Infinity', 'NaN', '12px']) {
    const result = await runCommand(command, raw)
    assert.equal(result.kind, 'error', `raw=${JSON.stringify(raw)}`)
    assert.equal(typeof result.text, 'string')
    assert.ok(result.text.length > 0)
  }
})

test('disposer unregisters command then tool and is idempotent', async () => {
  const m = await mount()
  m.dispose()
  assert.equal(m.calls.commandDispose, 1)
  assert.equal(m.calls.toolDispose, 1)
  assert.deepEqual(m.calls.order, ['command', 'tool'])
  m.dispose()
  assert.equal(m.calls.commandDispose, 1, 'command dispose must not repeat')
  assert.equal(m.calls.toolDispose, 1, 'tool dispose must not repeat')
})

test('a failing command registration rolls the tool registration back', async () => {
  const m = await mount({ commandRegisterThrows: true })
  assert.ok(m.applyError instanceof Error)
  assert.equal(m.calls.toolDispose, 1, 'registered tool must be rolled back')
  assert.equal(m.calls.commandDispose, 0)
})

test('a failing tool registration leaves no command behind', async () => {
  const m = await mount({ toolRegisterThrows: true })
  assert.ok(m.applyError instanceof Error)
  assert.equal(m.commands.length, 0)
})

test('locale files and package metadata stay consistent', async () => {
  const base = new URL('..', import.meta.url)
  const en = JSON.parse(readFileSync(new URL('locale/en.json', base), 'utf8'))
  const zh = JSON.parse(readFileSync(new URL('locale/zh.json', base), 'utf8'))
  for (const locale of [en, zh]) {
    for (const key of ['title', 'description', 'detail']) {
      assert.equal(typeof locale.meta[key], 'string')
      assert.ok(locale.meta[key].length > 0)
    }
  }
  assert.deepEqual(Object.keys(en.meta).sort(), Object.keys(zh.meta).sort())

  const pkg = JSON.parse(readFileSync(new URL('package.json', base), 'utf8'))
  assert.equal(pkg.name, 'dsh-token-furnace')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.exports['.'], './index.js')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.ok(fileURLToPath(new URL('cordis.patch.yml', base)).length > 0)
})
