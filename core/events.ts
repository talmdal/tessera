// core/events.ts
import { Event } from '@tessera/types'

export class Emitter<T> {
  private listeners = new Set<(value: T) => void>()

  readonly event: Event<T> = listener => {
    this.listeners.add(listener)
    return {
      dispose: () => {
        this.listeners.delete(listener)
      }
    }
  }

  fire(value: T) {
    for (const listener of [...this.listeners]) listener(value)
  }
}
