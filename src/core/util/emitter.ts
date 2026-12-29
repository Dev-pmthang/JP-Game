export type Listener<E> = (event: E) => void;

/** Minimal typed event emitter. `on` returns the function that unsubscribes. */
export class Emitter<E> {
  private listeners = new Set<Listener<E>>();

  on(listener: Listener<E>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event: E): void {
    for (const listener of [...this.listeners]) listener(event);
  }

  clear(): void {
    this.listeners.clear();
  }
}
