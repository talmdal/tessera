// How the book's views reach the main process.
import { useEffect, useState } from 'react'
import { createRendererLogger } from '@tessera/types'

const log = createRendererLogger('plugin.book')

/** Runs a command, as a menu item would, with arguments. Resolves with the command's result. */
export function runCommand<T = unknown>(id: string, ...args: unknown[]): Promise<T> {
  return window.api.invoke<T>('shell:commands.execute', { id, args })
}

/**
 * A value the privileged side owns: subscribe to its change event first, then request the current value, so nothing
 * is missed in between. A change that arrives before the reply wins, since it is newer.
 */
export function useFollowed<T>(channel: string, event: string): T | undefined {
  const [state, setState] = useState<{ value: T } | undefined>()

  useEffect(() => {
    let live = true
    const stop = window.api.on<T>(event, value => {
      if (live) setState({ value })
    })
    window.api.invoke<T>(channel).then(
      value => {
        if (live) setState(current => current ?? { value })
      },
      err => log.error(`[book] Could not load ${channel}`, err)
    )
    return () => {
      live = false
      stop()
    }
  }, [channel, event])

  return state?.value
}

/** Ends a reason with a full stop when it has no closing punctuation, so the sentence after it reads as one. */
export const asSentence = (text: string) => (/[.!?…]["”’)]?$/.test(text.trim()) ? text.trim() : `${text.trim()}.`)

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

/** "today at 18:42", "yesterday at 09:15", or "12 Nov 2026 at 20:03", in the user's locale. */
export function whenText(iso: string, now = new Date()): string {
  const when = new Date(iso)
  const time = when.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  if (sameDay(when, now)) return `today at ${time}`
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (sameDay(when, yesterday)) return `yesterday at ${time}`
  return `${when.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} at ${time}`
}
