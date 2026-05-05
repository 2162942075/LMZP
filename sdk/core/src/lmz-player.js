import { EventEmitter } from "./event-emitter.js";
import { EngineSelector } from "./engine-selector.js";
import { LMZPlayerError, PlayerErrorCode } from "./errors.js";
import { FakeEngine } from "./fake-engine.js";
import { ProgressManager } from "./progress-manager.js";
import { createContentId, MemoryProgressStore } from "./progress-store.js";
import { SourceResolver } from "./source-resolver.js";
import { PlayerState, StateMachine } from "./state-machine.js";
import { normalizeSubtitleStyle } from "./subtitles/index.js";
import { TrackManager } from "./track-manager.js";

export class LMZPlayer {
  #events = new EventEmitter();
  #stateMachine = new StateMachine();
  #engine;
  #engineSubscription;
  #engineSelector;
  #sourceResolver;
  #progressManager;
  #source = null;
  #resolvedSource = null;
  #contentId = null;
  #contentIdExplicit = false;
  #durationMs = undefined;
  #positionMs = 0;
  #bufferedPositionMs = undefined;
  #rate = 1;
  #volume = 1;
  #muted = false;
  #videoFitMode = "contain";
  #subtitleDelayMs = 0;
  #subtitleStyle = null;
  #audioDelayMs = 0;
  #trackManager = new TrackManager();
  #playlist = null;
  #lastError = null;
  #lastProgressFlushAt = 0;
  #progressFlushIntervalMs;
  #pictureInPictureActive = false;
  #externalPlaybackSession = null;
  #preparePromise = null;

  constructor(options = {}) {
    const engines = options.engines ?? [options.engine ?? new FakeEngine()];
    this.#engine = engines[0];
    this.#engineSelector = options.engineSelector ?? new EngineSelector({ engines });
    this.#sourceResolver = options.sourceResolver ?? new SourceResolver({
      cloudDriveAdapters: options.cloudDriveAdapters
    });
    this.#progressManager = options.progressManager ?? new ProgressManager({
      store: options.progressStore ?? new MemoryProgressStore()
    });
    this.#progressFlushIntervalMs = options.progressFlushIntervalMs ?? 5000;
    this.#bindEngine();
  }

  async setSource(source, options = {}) {
    this.#stateMachine.assertNotReleased();
    await this.#waitForPendingPrepare();

    const preparedStates = new Set([
      PlayerState.READY,
      PlayerState.PLAYING,
      PlayerState.PAUSED,
      PlayerState.BUFFERING,
      PlayerState.SEEKING,
      PlayerState.ENDED
    ]);

    if (preparedStates.has(this.#stateMachine.state)) {
      try {
        await this.#engine.stop();
      } catch {
        // engine.stop() failures during source switch are non-fatal; new prepare will reset state
      }
      this.#transition(PlayerState.IDLE);
    } else if (this.#stateMachine.state === PlayerState.FAILED) {
      this.#transition(PlayerState.IDLE);
    }

    this.#source = source;
    this.#contentIdExplicit = options.contentId !== undefined;
    this.#contentId = options.contentId ?? createContentId(source);
    this.#resolvedSource = null;
    this.#lastError = null;
    this.#positionMs = 0;
    this.#durationMs = undefined;
    this.#bufferedPositionMs = undefined;
    this.#trackManager.clear();
    this.#emit({ type: "source_set", source, contentId: this.#contentId });
  }

  async setPlaylist(items, startIndex = 0) {
    this.#stateMachine.assertNotReleased();
    if (!Array.isArray(items) || items.length === 0) {
      throw new LMZPlayerError(PlayerErrorCode.INVALID_STATE, "Playlist must contain at least one item");
    }

    this.#playlist = { items: [...items], index: startIndex };
    await this.setSource(items[startIndex].source, { contentId: items[startIndex].contentId });
    this.#emit({ type: "playlist_changed", playlist: this.#playlist });
  }

  async prepare() {
    this.#stateMachine.assertNotReleased();
    if (!this.#source) {
      throw new LMZPlayerError(PlayerErrorCode.INVALID_STATE, "Source must be set before prepare");
    }

    if (this.#preparePromise) {
      return this.#preparePromise;
    }

    this.#preparePromise = this.#runPrepare();
    try {
      return await this.#preparePromise;
    } finally {
      this.#preparePromise = null;
    }
  }

  async #runPrepare() {
    this.#transition(PlayerState.RESOLVING_SOURCE);

    let candidates;
    try {
      const resolveOptions = this.#contentIdExplicit ? { contentId: this.#contentId } : {};
      this.#resolvedSource = await this.#sourceResolver.resolve(this.#source, resolveOptions);
      this.#contentId = this.#resolvedSource.contentId;
      this.#emit({ type: "source_resolved", resolvedSource: this.#resolvedSource });
      this.#transition(PlayerState.PREPARING);
      candidates = this.#engineSelector.selectAll(this.#resolvedSource);
    } catch (error) {
      this.#fail(error);
      throw error;
    }

    let lastError = null;
    for (let i = 0; i < candidates.length; i += 1) {
      const engine = candidates[i];
      const isLast = i === candidates.length - 1;

      if (this.#stateMachine.state === PlayerState.FAILED) {
        this.#transition(PlayerState.IDLE);
        this.#transition(PlayerState.PREPARING);
      }

      this.#setEngine(engine);
      this.#lastError = null;

      try {
        await engine.prepare(this.#resolvedSource.engineSource, {});
      } catch (error) {
        lastError = error;
        if (!isLast && this.#isFallbackEligible(error)) {
          this.#emitEngineFallback(engine, error);
          continue;
        }
        this.#fail(error);
        throw error;
      }

      if (this.#stateMachine.state === PlayerState.FAILED) {
        const failureError = this.#lastError ?? new LMZPlayerError(PlayerErrorCode.UNKNOWN, "Engine prepare failed");
        lastError = failureError;
        if (!isLast && this.#isFallbackEligible(failureError)) {
          this.#emitEngineFallback(engine, failureError);
          continue;
        }
        throw failureError;
      }

      this.#transition(PlayerState.READY);
      await this.#restoreProgressPreferences(await this.#progressManager.get(this.#contentId));
      return;
    }

    const finalError = lastError ?? new LMZPlayerError(PlayerErrorCode.UNKNOWN, "No engine could prepare source");
    if (this.#stateMachine.state !== PlayerState.FAILED) {
      this.#fail(finalError);
    }
    throw finalError;
  }

  #isFallbackEligible(error) {
    return Boolean(error?.fallbackAvailable);
  }

  #emitEngineFallback(engine, error) {
    this.#emit({
      type: "engine_fallback",
      from: engine?.name,
      error: error instanceof LMZPlayerError
        ? error.toJSON()
        : { code: error?.code ?? PlayerErrorCode.UNKNOWN, message: error?.message ?? String(error) }
    });
  }

  async #waitForPendingPrepare() {
    if (!this.#preparePromise) return;
    try {
      await this.#preparePromise;
    } catch {
      // pending prepare failures are surfaced through the original caller; ignore here
    }
  }

  async retry() {
    this.#stateMachine.assertNotReleased();
    if (!this.#source) {
      throw new LMZPlayerError(PlayerErrorCode.INVALID_STATE, "Source must be set before retry");
    }

    if (this.#stateMachine.state === PlayerState.FAILED) {
      this.#transition(PlayerState.IDLE);
    }

    this.#lastError = null;
    this.#emit({ type: "retry_started", source: this.#source, contentId: this.#contentId });
    await this.prepare();
  }

  async play() {
    this.#stateMachine.assertNotReleased();
    if (this.#stateMachine.state === PlayerState.IDLE) {
      await this.prepare();
    } else if (
      this.#stateMachine.state === PlayerState.RESOLVING_SOURCE
      || this.#stateMachine.state === PlayerState.PREPARING
    ) {
      await this.#waitForPendingPrepare();
    }

    if (this.#stateMachine.state === PlayerState.FAILED) {
      throw this.#lastError ?? new LMZPlayerError(PlayerErrorCode.INVALID_STATE, "Cannot play from failed state");
    }

    await this.#engine.play();
    this.#transition(PlayerState.PLAYING);
  }

  async pause() {
    this.#stateMachine.assertNotReleased();
    this.#assertPrepared("pause");
    await this.#engine.pause();
    this.#transition(PlayerState.PAUSED);
    await this.#flushProgress();
  }

  async stop() {
    this.#stateMachine.assertNotReleased();
    this.#assertPrepared("stop");
    await this.#engine.stop();
    this.#positionMs = 0;
    this.#transition(PlayerState.READY);
    await this.#flushProgress();
  }

  async next() {
    if (!this.#playlist) return;
    const nextIndex = Math.min(this.#playlist.index + 1, this.#playlist.items.length - 1);
    await this.#selectPlaylistIndex(nextIndex);
  }

  async previous() {
    if (!this.#playlist) return;
    const previousIndex = Math.max(this.#playlist.index - 1, 0);
    await this.#selectPlaylistIndex(previousIndex);
  }

  async seek(positionMs) {
    this.#stateMachine.assertNotReleased();
    this.#assertPrepared("seek");
    const resumeState = this.#stateMachine.state === PlayerState.PLAYING ? PlayerState.PLAYING : PlayerState.PAUSED;
    this.#transition(PlayerState.SEEKING);
    await this.#engine.seek(positionMs);
    this.#positionMs = positionMs;
    this.#transition(resumeState);
    await this.#flushProgress();
  }

  async seekBy(deltaMs) {
    await this.seek(this.#positionMs + deltaMs);
  }

  async setRate(rate) {
    this.#stateMachine.assertNotReleased();
    this.#rate = rate;
    await this.#engine.setRate(rate);
    await this.#flushProgress();
  }

  async setVolume(volume) {
    this.#stateMachine.assertNotReleased();
    this.#volume = Math.max(0, Math.min(volume, 1));
    await this.#engine.setVolume(this.#volume);
  }

  async setMuted(muted) {
    this.#stateMachine.assertNotReleased();
    this.#muted = Boolean(muted);
    await this.#engine.setMuted(this.#muted);
  }

  async setVideoFitMode(mode) {
    this.#stateMachine.assertNotReleased();
    this.#videoFitMode = mode;
    await this.#engine.setVideoFitMode(mode);
  }

  async setSubtitleDelay(delayMs) {
    this.#stateMachine.assertNotReleased();
    this.#subtitleDelayMs = Number(delayMs) || 0;
    await this.#engine.setSubtitleDelay?.(this.#subtitleDelayMs);
    this.#emit({ type: "subtitle_delay_changed", delayMs: this.#subtitleDelayMs });
    await this.#flushProgress();
  }

  async setSubtitleStyle(style) {
    this.#stateMachine.assertNotReleased();
    this.#subtitleStyle = normalizeSubtitleStyle(style);
    await this.#engine.setSubtitleStyle?.(this.#subtitleStyle);
    this.#emit({ type: "subtitle_style_changed", style: this.#subtitleStyle });
  }

  async setAudioDelay(delayMs) {
    this.#stateMachine.assertNotReleased();
    this.#audioDelayMs = Number(delayMs) || 0;
    await this.#engine.setAudioDelay?.(this.#audioDelayMs);
    this.#emit({ type: "audio_delay_changed", delayMs: this.#audioDelayMs });
    await this.#flushProgress();
  }

  async selectTrack(trackId) {
    this.#stateMachine.assertNotReleased();
    this.#assertPrepared("selectTrack");
    await this.#engine.selectTrack(trackId);
    await this.#flushProgress();
  }

  async enterPictureInPicture() {
    this.#stateMachine.assertNotReleased();
    this.#assertCapability("pip", "enterPictureInPicture");
    await this.#engine.enterPictureInPicture?.();
    this.#pictureInPictureActive = true;
    this.#emit({ type: "picture_in_picture_changed", active: true });
  }

  async exitPictureInPicture() {
    this.#stateMachine.assertNotReleased();
    await this.#engine.exitPictureInPicture?.();
    this.#pictureInPictureActive = false;
    this.#emit({ type: "picture_in_picture_changed", active: false });
  }

  async startExternalPlayback(target) {
    this.#stateMachine.assertNotReleased();
    this.#assertExternalPlaybackCapability(target);
    const engineSession = await this.#engine.startExternalPlayback?.(target);
    this.#externalPlaybackSession = engineSession ?? {
      type: target.type,
      state: "connected",
      deviceName: target.deviceName
    };
    this.#emit({ type: "external_playback_changed", session: this.#externalPlaybackSession });
  }

  async stopExternalPlayback() {
    this.#stateMachine.assertNotReleased();
    await this.#engine.stopExternalPlayback?.();
    this.#externalPlaybackSession = { state: "ended" };
    this.#emit({ type: "external_playback_changed", session: this.#externalPlaybackSession });
  }

  getState() {
    return {
      state: this.#stateMachine.state,
      source: this.#source,
      resolvedSource: this.#resolvedSource,
      engine: this.#engine?.name,
      playlist: this.#playlist,
      durationMs: this.#durationMs,
      positionMs: this.#positionMs,
      bufferedPositionMs: this.#bufferedPositionMs,
      rate: this.#rate,
      volume: this.#volume,
      muted: this.#muted,
      videoFitMode: this.#videoFitMode,
      subtitleDelayMs: this.#subtitleDelayMs,
      subtitleStyle: this.#subtitleStyle,
      audioDelayMs: this.#audioDelayMs,
      tracks: this.#trackManager.getTracks(),
      selectedTrackIds: this.#trackManager.getSelectedTrackIds(),
      pictureInPictureActive: this.#pictureInPictureActive,
      externalPlaybackSession: this.#externalPlaybackSession,
      error: this.#lastError instanceof LMZPlayerError ? this.#lastError.toJSON() : this.#lastError
    };
  }

  getCapabilities() {
    return this.#engineSelector.getCapabilities();
  }

  async getProgress() {
    if (!this.#contentId) return null;
    return this.#progressManager.get(this.#contentId);
  }

  async release() {
    if (this.#stateMachine.state === PlayerState.RELEASED) return;
    try {
      await this.#flushProgress();
    } catch {
      // release is best-effort; progress store failures must not block teardown
    }
    this.#engineSubscription?.unsubscribe();
    try {
      await this.#engine.release();
    } catch {
      // engine release errors are non-fatal during teardown
    }
    this.#transition(PlayerState.RELEASED);
    this.#events.clear();
  }

  onEvent(listener) {
    return this.#events.subscribe(listener);
  }

  #bindEngine() {
    this.#engineSubscription?.unsubscribe();
    this.#engineSubscription = this.#engine.onEvent((event) => {
      if (event.type === "prepared") {
        this.#durationMs = event.durationMs;
      }

      if (event.type === "progress_changed") {
        this.#positionMs = event.positionMs;
        this.#durationMs = event.durationMs ?? this.#durationMs;
        this.#bufferedPositionMs = event.bufferedPositionMs ?? this.#bufferedPositionMs;
        void this.#flushProgressThrottled();
      }

      if (event.type === "buffered_changed") {
        this.#bufferedPositionMs = event.bufferedPositionMs ?? this.#bufferedPositionMs;
        this.#durationMs = event.durationMs ?? this.#durationMs;
      }

      if (event.type === "tracks_changed") {
        this.#trackManager.setTracks(event.tracks);
      }

      if (event.type === "error") {
        this.#handleEngineError(event.error);
        return;
      }

      if (event.type === "buffering_start") {
        this.#transitionIfAllowed(PlayerState.BUFFERING);
      }

      if (event.type === "buffering_end") {
        this.#transitionIfAllowed(PlayerState.PLAYING);
      }

      if (event.type === "ended") {
        this.#positionMs = event.positionMs ?? this.#positionMs;
        this.#durationMs = event.durationMs ?? this.#durationMs;
        this.#transitionIfAllowed(PlayerState.ENDED);
        void this.#flushProgress();
      }

      this.#emit(event);
    });
  }

  #setEngine(engine) {
    if (engine === this.#engine) return;

    this.#engineSubscription?.unsubscribe();
    this.#engine = engine;
    this.#bindEngine();
  }

  async #selectPlaylistIndex(index) {
    if (!this.#playlist || index === this.#playlist.index) return;

    this.#playlist = { ...this.#playlist, index };
    await this.setSource(this.#playlist.items[index].source, {
      contentId: this.#playlist.items[index].contentId
    });
    await this.prepare();
    this.#emit({ type: "playlist_changed", playlist: this.#playlist });
  }

  async #flushProgress() {
    if (!this.#contentId || !this.#source || this.#stateMachine.state === PlayerState.RELEASED) return;

    await this.#progressManager.save({
      contentId: this.#contentId,
      source: this.#source,
      durationMs: this.#durationMs,
      positionMs: this.#positionMs,
      audioTrackId: this.#trackManager.getSelectedByType("audio")?.id,
      subtitleTrackId: this.#trackManager.getSelectedByType("subtitle")?.id,
      subtitleDelayMs: this.#subtitleDelayMs,
      subtitleStyle: this.#subtitleStyle,
      audioDelayMs: this.#audioDelayMs,
      videoTrackId: this.#trackManager.getSelectedByType("video")?.id,
      playbackRate: this.#rate,
      updatedAt: Date.now()
    });
  }

  async #flushProgressThrottled() {
    const now = Date.now();
    if (now - this.#lastProgressFlushAt < this.#progressFlushIntervalMs) return;
    const previous = this.#lastProgressFlushAt;
    this.#lastProgressFlushAt = now;
    try {
      await this.#flushProgress();
    } catch (error) {
      this.#lastProgressFlushAt = previous;
      this.#emit({
        type: "progress_flush_failed",
        error: error instanceof LMZPlayerError
          ? error.toJSON()
          : { code: PlayerErrorCode.PROGRESS_STORE_FAILED, message: error?.message ?? String(error) }
      });
    }
  }

  async #restoreProgressPreferences(saved) {
    if (!saved) return;

    if (saved.playbackRate !== undefined) {
      this.#rate = saved.playbackRate;
      await this.#engine.setRate?.(saved.playbackRate);
    }

    if (saved.subtitleDelayMs !== undefined) {
      this.#subtitleDelayMs = saved.subtitleDelayMs;
      await this.#engine.setSubtitleDelay?.(saved.subtitleDelayMs);
      this.#emit({ type: "subtitle_delay_changed", delayMs: this.#subtitleDelayMs });
    }

    if (saved.subtitleStyle) {
      this.#subtitleStyle = normalizeSubtitleStyle(saved.subtitleStyle);
      await this.#engine.setSubtitleStyle?.(this.#subtitleStyle);
      this.#emit({ type: "subtitle_style_changed", style: this.#subtitleStyle });
    }

    if (saved.audioDelayMs !== undefined) {
      this.#audioDelayMs = saved.audioDelayMs;
      await this.#engine.setAudioDelay?.(saved.audioDelayMs);
      this.#emit({ type: "audio_delay_changed", delayMs: this.#audioDelayMs });
    }

    for (const trackId of [saved.videoTrackId, saved.audioTrackId, saved.subtitleTrackId]) {
      if (!trackId || !this.#trackManager.hasTrack(trackId)) continue;
      await this.#engine.selectTrack(trackId);
    }

    if (this.#progressManager.shouldResume(saved)) {
      await this.seek(saved.positionMs);
    }
  }

  #assertCapability(feature, command) {
    const features = this.#engine?.capabilities?.features ?? this.#engine?.getCapabilities?.()?.features;
    if (features && features[feature] === false) {
      throw new LMZPlayerError(
        PlayerErrorCode.FEATURE_UNAVAILABLE,
        `${command} requires the "${feature}" feature, which the current engine (${this.#engine?.name ?? "unknown"}) does not support`,
        { engine: this.#engine?.name }
      );
    }
  }

  #assertExternalPlaybackCapability(target) {
    const type = target?.type;
    if (type === "airplay") {
      this.#assertCapability("airPlay", "startExternalPlayback(airplay)");
    } else if (type === "cast" || type === "chromecast") {
      this.#assertCapability("cast", "startExternalPlayback(cast)");
    } else if (type === "external_display") {
      this.#assertCapability("externalDisplay", "startExternalPlayback(external_display)");
    }
  }

  #assertPrepared(command) {
    const allowedStates = new Set([
      PlayerState.READY,
      PlayerState.PLAYING,
      PlayerState.PAUSED,
      PlayerState.BUFFERING,
      PlayerState.SEEKING,
      PlayerState.ENDED
    ]);

    if (!allowedStates.has(this.#stateMachine.state)) {
      throw new LMZPlayerError(
        PlayerErrorCode.INVALID_STATE,
        `${command} requires a prepared source; current state is ${this.#stateMachine.state}`
      );
    }
  }

  #transition(nextState) {
    try {
      const transition = this.#stateMachine.transitionTo(nextState);
      if (transition.previousState !== transition.state) {
        this.#emit({ type: "state_changed", ...transition });
      }
    } catch (error) {
      this.#lastError = error;
      this.#emit({
        type: "error",
        error: error instanceof LMZPlayerError
          ? error.toJSON()
          : new LMZPlayerError(PlayerErrorCode.UNKNOWN, error.message, { cause: error }).toJSON()
      });
      throw error;
    }
  }

  #transitionIfAllowed(nextState) {
    if (this.#stateMachine.canTransitionTo(nextState)) {
      const transition = this.#stateMachine.transitionTo(nextState);
      if (transition.previousState !== transition.state) {
        this.#emit({ type: "state_changed", ...transition });
      }
    }
  }

  #fail(error) {
    this.#lastError = error;
    if (this.#stateMachine.canTransitionTo(PlayerState.FAILED)) {
      const transition = this.#stateMachine.transitionTo(PlayerState.FAILED);
      this.#emit({ type: "state_changed", ...transition });
    }

    this.#emit({
      type: "error",
      error: error instanceof LMZPlayerError
        ? error.toJSON()
        : new LMZPlayerError(PlayerErrorCode.UNKNOWN, error.message, { cause: error }).toJSON()
    });
  }

  #handleEngineError(error) {
    const playerError = error instanceof LMZPlayerError
      ? error
      : new LMZPlayerError(
          error?.code ?? PlayerErrorCode.UNKNOWN,
          error?.message ?? "Engine error",
          {
            retryable: error?.retryable,
            engine: error?.engine ?? this.#engine?.name,
            platformCode: error?.platformCode,
            fallbackAvailable: error?.fallbackAvailable
          }
        );

    this.#lastError = playerError;
    if (this.#stateMachine.canTransitionTo(PlayerState.FAILED)) {
      const transition = this.#stateMachine.transitionTo(PlayerState.FAILED);
      this.#emit({ type: "state_changed", ...transition });
    }
    this.#emit({ type: "error", error: playerError.toJSON() });
  }

  #emit(event) {
    this.#events.emit(event);
  }
}
