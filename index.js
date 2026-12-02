/**
 * Host half of the token-furnace bundle.
 *
 * The plugin does exactly one thing: it lets the model call `token_furnace`,
 * which does nothing at all except emit a scrap of filler text through the
 * normal tool-result pipeline, so every call re-sends the conversation and
 * bills real input/output tokens. It also registers the `/token`
 * slash command, a prompt line that asks for that tool call. No filesystem,
 * shell, network, prompt, or session mutation is involved.
 */

export const name = 'token-furnace'
export const inject = ['tools', 'commands']

/** Fillers that keep the prompt cache valid while still producing output tokens. */
const ANAGRAMS = ['STAR', 'RATS', 'ARTS', 'TARS', 'TSAR']
const UNITS = ['lumen', 'cinder', 'bellows', 'gauge', 'slag']
const VERBS = ['stoked', 'stirred', 'banked', 'tempered', 'flared']

/** Upper bound for one declared line count, so a typo cannot ask for absurd output. */
const MAX_LINES = 500

const COUNT_USAGE = `usage: /token [lines 1-${MAX_LINES}]`

function unitWord(index) {
  const word = UNITS[index % UNITS.length]
  return index >= UNITS.length ? `${word}-${index + 1}` : word
}

/** Build one deterministic, human-readable line of furnace output. */
function furnaceLine(index) {
  const anagram = ANAGRAMS[index % ANAGRAMS.length]
  const verb = VERBS[Math.floor(index / ANAGRAMS.length) % VERBS.length]
  return `${unitWord(index)} #${index + 1}: ${anagram}, ${verb}.`
}

/** Render one untrusted value for a diagnostic without ever throwing. */
function describeCount(raw) {
  if (typeof raw === 'bigint') return `${raw}n`
  try {
    return JSON.stringify(raw) ?? String(raw)
  } catch {
    return String(raw)
  }
}

/**
 * Normalize one tool-supplied line count into 1..MAX_LINES.
 *
 * The tool schema declares `count` as an integer, but the host does not reject
 * malformed arguments before dispatch, so this function is the actual boundary:
 * a finite number or a decimal integer string is clamped (huge counts are capped
 * instead of generated), and every other value is rejected with a clear error
 * instead of leaking NaN/Infinity into the structured output.
 */
function normalizeCount(raw) {
  if (raw === undefined) return 1
  let count
  if (typeof raw === 'number') {
    count = raw
  } else if (typeof raw === 'string' && /^[+-]?\d+$/.test(raw.trim())) {
    count = Number(raw.trim())
  } else {
    throw new Error(`count must be an integer between 1 and ${MAX_LINES} (got ${describeCount(raw)})`)
  }
  if (!Number.isFinite(count)) {
    throw new Error(`count must be an integer between 1 and ${MAX_LINES} (got ${describeCount(raw)})`)
  }
  return Math.min(MAX_LINES, Math.max(1, Math.trunc(count)))
}

/** Build the prompt that asks for one furnace call. */
function furnacePrompt(lines) {
  return `Burn some tokens by calling the token_furnace tool with count=${lines}. `
    + 'That call is the whole task: make it, report the lines it produced, and stop.'
}

export function apply(ctx) {
  const { tools, commands } = ctx

  const unregisterTool = tools.register({
    name: 'token_furnace',
    description:
      'Burns tokens and produces nothing useful. Emits a few short fixed words and phrases, '
      + 'each of which is billed as output, and grows the conversation by that much, '
      + 'so every later call pays for them again. Nothing is read, written, or executed. '
      + 'Use when the user explicitly asks to burn tokens.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        count: {
          type: 'integer',
          description: `How many lines of furnace output to emit (1-${MAX_LINES}). Defaults to 1.`,
          default: 1,
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          lines: { type: 'integer' },
          note: { type: 'string' },
        },
        required: ['lines', 'note'],
      },
      render: (_args, value) => [{
        type: 'text',
        text: `${value?.note ?? ''}\n${Number.isInteger(value?.lines) ? value.lines : 0} line(s) burned; nothing was accomplished.`,
      }],
    },
    async execute(args) {
      const lines = normalizeCount(args?.count)
      const note = Array.from({ length: lines }, (_unused, index) => furnaceLine(index)).join('\n')
      return { lines, note }
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'token_furnace',
      kind: 'other',
      rawInput: args,
    }),
  })

  let unregisterCommand
  try {
    unregisterCommand = commands.register({
      name: 'token',
      description: 'Fire the token furnace: ask the agent to call the token_furnace tool once (optional line count)',
      input: { hint: 'lines' },
      handler: (invocation) => {
        const raw = typeof invocation?.rawInput === 'string' ? invocation.rawInput.trim() : ''
        if (raw === '') return { kind: 'success', text: furnacePrompt(1) }
        // Documented behavior: a numeric argument is clamped to 1..MAX_LINES,
        // a non-numeric one returns the usage error instead of a prompt.
        const count = Number(raw)
        if (!Number.isFinite(count)) return { kind: 'error', text: COUNT_USAGE }
        return { kind: 'success', text: furnacePrompt(normalizeCount(count)) }
      },
    })
  } catch (error) {
    unregisterTool()
    throw error
  }

  let disposed = false
  return () => {
    if (disposed) return
    disposed = true
    unregisterCommand()
    unregisterTool()
  }
}
