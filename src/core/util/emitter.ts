export type Listener<E> = (event: E) => void;

/**
 * Minimal typed event emitter. `on` returns the function that unsubscribes.
 *
 * Listeners are observers: one that throws must not stop the others, nor the
 * code that emitted the event, which is usually halfway through an update.
 * A failure is handed to `reportError` (the console unless replaced).
 */
export class Emitter<E> {
  private listeners = new Set<Listener<E>>();

  constructor(
    private readonly reportError: (error: unknown) => void = (error) => console.error('An event listener failed.', error),
  ) {}

  on(listener: Listener<E>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event: E): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(event);
      } catch (error) {
        this.reportError(error);
      }
    }
  }
}
