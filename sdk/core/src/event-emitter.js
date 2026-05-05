export class EventEmitter {
  #listeners = new Set();

  subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("listener must be a function");
    }

    this.#listeners.add(listener);
    return {
      unsubscribe: () => {
        this.#listeners.delete(listener);
      }
    };
  }

  emit(event) {
    for (const listener of [...this.#listeners]) {
      listener(event);
    }
  }

  clear() {
    this.#listeners.clear();
  }
}
