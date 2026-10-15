import { describe, expect, test } from 'claude-code/testing'
import { scrubText } from './scrub.ts'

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

test('redacts a token glued to a preceding word char', () => {
  expect(scrubText(`\\n${GH}`)).toBe('\\n[REDACTED:github-pat]')
})
