export class LocalStorageProgressStore {
  constructor(options = {}) {
    this.storage = options.storage ?? globalThis.localStorage;
    this.prefix = options.prefix ?? "lmz-player:progress:";
  }

  async get(contentId) {
    if (!contentId) return null;
    const raw = this.storage?.getItem?.(this.#key(contentId));
    if (!raw) return null;

    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async put(progress) {
    if (!progress?.contentId) return;
    this.storage?.setItem?.(this.#key(progress.contentId), JSON.stringify(progress));
  }

  async delete(contentId) {
    if (!contentId) return;
    this.storage?.removeItem?.(this.#key(contentId));
  }

  async clearForProfile(profileId) {
    for (const key of this.#keys()) {
      const raw = this.storage?.getItem?.(key);
      if (!raw) continue;

      try {
        const progress = JSON.parse(raw);
        if (progress.profileId === profileId) {
          this.storage?.removeItem?.(key);
        }
      } catch {
        this.storage?.removeItem?.(key);
      }
    }
  }

  async clearAll() {
    for (const key of this.#keys()) {
      this.storage?.removeItem?.(key);
    }
  }

  #key(contentId) {
    return `${this.prefix}${contentId}`;
  }

  #keys() {
    if (!this.storage) return [];
    const keys = [];
    for (let index = 0; index < this.storage.length; index += 1) {
      const key = this.storage.key(index);
      if (key?.startsWith(this.prefix)) {
        keys.push(key);
      }
    }
    return keys;
  }
}
