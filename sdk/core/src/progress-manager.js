import { MemoryProgressStore } from "./progress-store.js";

export class ProgressManager {
  constructor(options = {}) {
    this.store = options.store ?? new MemoryProgressStore();
    this.nearEndThresholdMs = options.nearEndThresholdMs ?? 30_000;
  }

  async get(contentId) {
    if (!contentId) return null;
    return this.store.get(contentId);
  }

  async save(snapshot) {
    if (!snapshot.contentId || !snapshot.source) return null;

    const durationMs = snapshot.durationMs;
    const positionMs = Math.max(0, snapshot.positionMs ?? 0);
    const completed = Boolean(durationMs && durationMs - positionMs < this.nearEndThresholdMs);
    const progress = {
      contentId: snapshot.contentId,
      sourceType: snapshot.source.type,
      durationMs,
      positionMs,
      completed,
      completionRatio: durationMs ? positionMs / durationMs : 0,
      audioTrackId: snapshot.audioTrackId,
      subtitleTrackId: snapshot.subtitleTrackId,
      subtitleDelayMs: snapshot.subtitleDelayMs,
      subtitleStyle: snapshot.subtitleStyle,
      audioDelayMs: snapshot.audioDelayMs,
      videoTrackId: snapshot.videoTrackId,
      playbackRate: snapshot.playbackRate,
      updatedAt: snapshot.updatedAt ?? Date.now()
    };

    await this.store.put(progress);
    return progress;
  }

  shouldResume(progress) {
    if (!progress || !progress.positionMs) return false;
    if (progress.positionMs < 10_000) return false;
    if (progress.durationMs && progress.durationMs - progress.positionMs < this.nearEndThresholdMs) return false;
    return true;
  }
}
