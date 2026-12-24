// Shapes drawn from gitleaks findings in synced session transcripts.
// Order matters: specific prefixes before the generic key=value rule.
// No leading \b: in JSON text a token can follow a literal `\n`, whose `n` is a word char.
const RULES: ReadonlyArray<[string, RegExp]> = [
  ['private-key', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g],
  ['github-pat', /(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/g],
  ['gitlab-pat', /glpat-[A-Za-z0-9_-]{20,}/g],
  ['stripe-key', /[sr]k_(?:live|test)_[A-Za-z0-9]{16,}\b/g],
  ['slack-token', /xox[abposr]-[A-Za-z0-9-]{10,}/g],
  ['anthropic-key', /sk-ant-[A-Za-z0-9_-]{20,}/g],
  // `sk-` also ends words like `task-`, so a letter or digit before it must close an escape or color code.
  ['openai-key', /(?:(?<![A-Za-z0-9])|(?<=\\(?:[bfnrt]|u[0-9A-Fa-f]{4})|\[[\d;]*m))sk-(?:proj-)?[A-Za-z0-9_-]{32,}/g],
  // Right after a word, only a key-like value counts: a capital, a digit and 20 letters or digits in a row.
  ['openai-key', /sk-(?=[A-Za-z0-9_-]{0,200}?[A-Za-z0-9]{20})(?=[A-Za-z0-9_-]{0,200}?[A-Z])(?=[A-Za-z0-9_-]{0,200}?\d)[A-Za-z0-9_-]{32,}/g],
  ['aws-key-id', /(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
  ['google-api-key', /AIza[0-9A-Za-z_-]{35}/g],
  ['jwt', /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
]

// Keeps the user and host, hides the password in scheme://user:pass@host.
const URL_CREDS = /(\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)([^\s@/]{3,})(@)/gi

// name=value / name: value where the name says secret and the value looks
// like one (12+ token chars with a digit and a letter), so code such as
// `password = process.env.PASSWORD` survives.
const ASSIGN =
  /(\b[\w.-]*(?:api[_-]?key|secret|token|passw(?:or)?d|pwd|credential)[\w.-]*["']?\s*[:=]\s*["']?)([A-Za-z0-9_\-+/=]{12,})/gi

const tag = (name: string) => `[REDACTED:${name}]`

export const scrubText = (s: string): string => {
  let out = s
  for (const [name, re] of RULES) out = out.replace(re, tag(name))
  out = out.replace(URL_CREDS, (_m, pre: string, _p, at: string) => `${pre}${tag('password')}${at}`)
  return out.replace(ASSIGN, (m, pre: string, val: string) =>
    /\d/.test(val) && /[A-Za-z]/.test(val) && !val.startsWith('[REDACTED') ? `${pre}${tag('secret')}` : m,
  )
}

// Rewrites every string in a JSON-shaped value; `base64` fields (images, PDFs) are left whole.
export const scrubDeep = (v: unknown): unknown => {
  if (typeof v === 'string') return scrubText(v)
  if (Array.isArray(v)) return v.map(scrubDeep)
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [k, k === 'base64' ? x : scrubDeep(x)]),
    )
  }
  return v
}
