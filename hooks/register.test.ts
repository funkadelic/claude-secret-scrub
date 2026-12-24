import { describe, expect, test } from 'claude-code/testing'
import { scrubDeep, scrubText } from './scrub.ts'

// Fixtures are assembled at runtime so scanners do not flag this file.
const GH = 'gh' + 'p_' + 'A1b2C3d4'.repeat(5)
const STRIPE = 'sk' + '_live_' + 'Zz9Yy8Xx7Ww6Vv5U'
const PEM = '-----BEGIN RSA ' + 'PRIVATE KEY-----\nMIIabc\n-----END RSA ' + 'PRIVATE KEY-----'

describe('scrubText', () => {
  test('redacts known token shapes', () => {
    expect(scrubText(`token ${GH} ok`)).toBe('token [REDACTED:github-pat] ok')
    expect(scrubText(STRIPE)).toBe('[REDACTED:stripe-key]')
    expect(scrubText(`x\n${PEM}\ny`)).toBe('x\n[REDACTED:private-key]\ny')
  })
  test('redacts URL passwords and secret assignments, keeps names', () => {
    expect(scrubText('https://bob:hunter2pass@example.com/x')).toBe(
      'https://bob:[REDACTED:password]@example.com/x',
    )
    expect(scrubText('API_KEY=' + 'q8Fj2kLm9Zp4Xw7Rt')).toBe('API_KEY=[REDACTED:secret]')
  })
  test('leaves ordinary code alone', () => {
    const code = 'const password = process.env.PASSWORD\ntoken: string'
    expect(scrubText(code)).toBe(code)
  })
})

test('scrubs a Bash result before it is recorded', async ($, on) => {
  on('tool.call', () => ({ result: { stdout: `GH_TOKEN=${GH}`, stderr: '', interrupted: false } }))
  const ran = await $.tool.call({ tool: 'Bash', command: 'env' })
  expect(JSON.stringify(ran.result)).not.toContain(GH)
  expect(JSON.stringify(ran.result)).toContain('[REDACTED:github-pat]')
})

test('passes a clean result through untouched', async ($, on) => {
  const clean = { stdout: 'hello', stderr: '', interrupted: false }
  on('tool.call', () => ({ result: clean }))
  const ran = await $.tool.call({ tool: 'Bash', command: 'echo hello' })
  expect(ran.result).toEqual(clean)
})

test('turns an errored result holding a secret into a scrubbed deny', async ($, on) => {
  on('tool.call', () => ({ isError: true, result: GH, text: `failed: ${GH}` }))
  const ran = await $.tool.call({ tool: 'Bash', command: 'false' })
  expect(ran.deny).toBe('failed: [REDACTED:github-pat]')
})

test('scrubs an errored result whose secret is only in result', async ($, on) => {
  const errors = [
    { ran: { result: `failed: ${GH}` }, deny: 'failed: [REDACTED:github-pat]' },
    { ran: { result: { stderr: GH } }, deny: '{"stderr":"[REDACTED:github-pat]"}' },
    { ran: { result: GH, text: 'exit code 1' }, deny: 'exit code 1' },
  ]
  let i = 0
  on('tool.call', () => ({ isError: true, ...errors[i]!.ran }))
  for (; i < errors.length; i++) {
    const ran = await $.tool.call({ tool: 'Bash', command: 'false' })
    expect(ran.deny).toBe(errors[i]!.deny)
  }
})

test('passes a clean errored result through untouched', async ($, on) => {
  on('tool.call', () => ({ isError: true, result: 'exit code 1' }))
  const ran = await $.tool.call({ tool: 'Bash', command: 'false' })
  expect(ran.deny).toBe(undefined)
  expect(ran.result).toBe('exit code 1')
})

const RUN = 'A1B2C3D4E5F6G7H8'
const TOKENS: Record<string, string> = {
  'github-pat': GH,
  'gitlab-pat': 'glp' + 'at-' + RUN + 'abcd',
  'stripe-key': STRIPE,
  'slack-token': 'xo' + 'xb-' + RUN,
  'anthropic-key': 'sk' + '-ant-' + RUN + 'abcd',
  'openai-key': 'sk' + '-proj-' + RUN + RUN,
  'aws-key-id': 'AK' + 'IA' + RUN,
  'google-api-key': 'AI' + 'za' + RUN + RUN + 'abc',
  jwt: ['ey' + 'J' + RUN, 'ey' + 'J' + RUN, RUN].join('.'),
}

// Escapes and color codes as they appear in JSON text and terminal output.
const GLUE = ['', '\\n', '\\t', '\\u000a', '\\u001b[32m', '\x1b[1;32m', 'MY_']

for (const [name, token] of Object.entries(TOKENS)) {
  test(`redacts ${name} glued to a preceding word char`, () => {
    for (const pre of GLUE) expect(scrubText(pre + token)).toBe(`${pre}[REDACTED:${name}]`)
  })
}

test('redacts a Google key ending in a dash', () => {
  const key = 'AI' + 'za' + RUN + RUN + 'ab-'
  for (const post of ['', '"', ' ', '\n', '-x']) {
    expect(scrubText(key + post)).toBe(`[REDACTED:google-api-key]${post}`)
  }
})

test('redacts an OpenAI key glued onto a word', () => {
  const mixed = 'aB3dE5fG7hJ9kL1mN2pQ'
  for (const key of ['sk' + '-' + mixed + mixed, 'sk' + '-proj-' + mixed + '_' + mixed]) {
    for (const pre of ['X', 'key', '7']) {
      expect(scrubText(pre + key)).toBe(`${pre}[REDACTED:openai-key]`)
    }
  }
})

test('leaves long slugs containing sk- alone', () => {
  const slugs = [
    'task-list-for-the-quarterly-planning-review',
    'disk-usage-report-for-the-staging-cluster',
    'disk-usage-Report-2026-12-24-for-the-Staging-Cluster',
  ]
  for (const slug of slugs) expect(scrubText(slug)).toBe(slug)
})

test('scrubs strings nested in arrays and leaves base64 data and other values alone', () => {
  const value = { list: [GH, 1, null, true], base64: GH, nested: { stdout: GH } }
  expect(scrubDeep(value)).toEqual({
    list: ['[REDACTED:github-pat]', 1, null, true],
    base64: GH,
    nested: { stdout: '[REDACTED:github-pat]' },
  })
})

test('leaves a secret-named assignment alone unless the value mixes letters and digits', () => {
  for (const line of ['token = resolveAccessToken', 'token = 123456789012345']) {
    expect(scrubText(line)).toBe(line)
  }
})

test('scrubs the message of a denied call', async ($, on) => {
  on('tool.call', () => ({ deny: `not allowed: ${GH}` }))
  const ran = await $.tool.call({ tool: 'Bash', command: 'env' })
  expect(ran.deny).toBe('not allowed: [REDACTED:github-pat]')
})

test('passes a clean denied call through untouched', async ($, on) => {
  on('tool.call', () => ({ deny: 'not allowed' }))
  const ran = await $.tool.call({ tool: 'Bash', command: 'env' })
  expect(ran.deny).toBe('not allowed')
})

test('withholds the output when scrubbing fails', async ($, on) => {
  // A value that refers to itself cannot be walked or serialized.
  const result: Record<string, unknown> = { stdout: GH }
  result.self = result
  on('tool.call', () => ({ result }))
  const ran = await $.tool.call({ tool: 'Bash', command: 'env' })
  expect(ran.deny).toBe('secret-scrub: scrub failed, output withheld.')
})

test('redacts a fine-grained GitHub token', () => {
  expect(scrubText('github' + '_pat_' + RUN + '_' + RUN)).toBe('[REDACTED:github-pat]')
})

test('redacts an all-lowercase OpenAI key after an escape or color code', () => {
  const key = 'sk' + '-' + 'abcdefgh'.repeat(5)
  for (const pre of ['', ' ', '\\n', '\\u000a', '\x1b[m', '\x1b[1;32m']) {
    expect(scrubText(pre + key)).toBe(`${pre}[REDACTED:openai-key]`)
  }
})

test('leaves a slug alone when it has a long word but no capital or no digit', () => {
  for (const slug of [
    'task-internationalizationwork-2026-for-the-website',
    'task-Internationalizationwork-for-the-Website-team',
  ]) {
    expect(scrubText(slug)).toBe(slug)
  }
})

test('redacts assignments however the secret is named or quoted', () => {
  const value = 'q8Fj2kLm9Zp4Xw7Rt'
  for (const pre of [
    'apikey=',
    'api-key: ',
    'my.app.token = ',
    'DB_PASSWD=',
    'password_v2=',
    '"client_secret" : "',
    "credential='",
  ]) {
    expect(scrubText(pre + value)).toBe(`${pre}[REDACTED:secret]`)
  }
})

test('scrubs error text even when the result is clean', async ($, on) => {
  on('tool.call', () => ({ isError: true, result: 'exit code 1', text: `failed: ${GH}` }))
  const ran = await $.tool.call({ tool: 'Bash', command: 'false' })
  expect(ran.deny).toBe('failed: [REDACTED:github-pat]')
})
