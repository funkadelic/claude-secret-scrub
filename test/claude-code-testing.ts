// Stands in for `claude-code/testing` under Vitest, which measures coverage and runs mutants.
// `claude plugin test` runs the same tests against the real engine.
import { test as vitestTest } from 'vitest'
import { register } from '../hooks/register.ts'

export { describe, expect } from 'vitest'

type Call = Record<string, unknown>
type Handler = (...args: unknown[]) => unknown
type Body = ($: unknown, on: (event: string, handler: Handler) => void) => unknown

export const test = (name: string, body: Body) =>
  vitestTest(name, async () => {
    const handlers: Record<string, Handler> = {}

    const registerOn = (_event: string, handler: Handler) => {
      handlers.hook = handler
      return { catch: (handler: Handler) => (handlers.error = handler) }
    }
    ;(register as unknown as (on: typeof registerOn) => void)(registerOn)

    const hook$ = { plugin: { name: 'secret-scrub' }, ui: { toast: () => undefined } }
    const call = async (e: Call) => {
      try {
        return await handlers.hook(hook$, e, async (event: unknown) => handlers.core(hook$, event))
      } catch (error) {
        return handlers.error(hook$, error)
      }
    }
    await body({ tool: { call } }, (_event, handler) => (handlers.core = handler))
  })
