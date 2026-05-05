#include "lmz/fake_engine.h"

#include <algorithm>
#include <stdexcept>
#include <utility>

namespace lmz {

namespace {

Capabilities default_capabilities() {
    Capabilities caps;
    caps.containers = {"mp4", "mkv", "webm"};
    caps.video_codecs = {"h264", "hevc", "vp9", "av1"};
    caps.audio_codecs = {"aac", "opus", "flac"};
    caps.subtitle_formats = {"srt", "webvtt", "ass"};
    caps.hdr = HdrCapabilities{true, true, false, true};
    caps.features.pip = true;
    caps.features.background_playback = true;
    caps.features.lock_screen_controls = true;
    caps.features.screenshots = true;
    caps.features.frame_step = true;
    caps.features.thumbnails = true;
    return caps;
}

std::vector<MediaTrack> default_tracks() {
    std::vector<MediaTrack> tracks;
    tracks.push_back(MediaTrack{"v-1080p", TrackType::kVideo, "1080p",
                                std::nullopt, std::nullopt, 1920, 1080,
                                std::nullopt, true});
    tracks.push_back(MediaTrack{"a-main", TrackType::kAudio, "Main",
                                std::string{"und"}, std::nullopt, std::nullopt,
                                std::nullopt, 2, true});
    tracks.push_back(MediaTrack{"s-off", TrackType::kSubtitle, "Off",
                                std::nullopt, std::nullopt, std::nullopt,
                                std::nullopt, std::nullopt, true});
    return tracks;
}

}

FakeEngine::FakeEngine(FakeEngineOptions options)
    : capabilities_(options.capabilities.value_or(default_capabilities())),
      tracks_(options.tracks.value_or(default_tracks())),
      duration_ms_(options.duration_ms) {}

FakeEngine::~FakeEngine() = default;

void FakeEngine::assert_not_released() const {
    if (released_) {
        throw std::runtime_error("Engine has been released");
    }
}

void FakeEngine::emit(PlayerEvent event) {
    auto snapshot = listeners_;
    for (const auto& [id, listener] : snapshot) {
        if (listeners_.find(id) == listeners_.end()) continue;
        listener(event);
    }
}

void FakeEngine::prepare(const EngineSource& source) {
    assert_not_released();
    source_ = source;
    emit(events::Prepared{duration_ms_});
    emit(events::TracksChanged{tracks_});
}

void FakeEngine::play() {
    assert_not_released();
    emit(events::FirstFrameRendered{1});
}

void FakeEngine::pause() {
    assert_not_released();
}

void FakeEngine::stop() {
    assert_not_released();
    position_ms_ = 0;
}

void FakeEngine::emit_progress() {
    emit(events::ProgressChanged{position_ms_, duration_ms_});
}

void FakeEngine::seek(std::int64_t position_ms) {
    assert_not_released();
    position_ms_ = std::clamp<std::int64_t>(position_ms, 0, duration_ms_);
    emit(events::SeekCompleted{position_ms_});
    emit_progress();
}

void FakeEngine::set_rate(double rate) {
    assert_not_released();
    rate_ = rate;
}

void FakeEngine::set_volume(double volume) {
    assert_not_released();
    volume_ = volume;
}

void FakeEngine::set_muted(bool muted) {
    assert_not_released();
    muted_ = muted;
}

void FakeEngine::set_video_fit_mode(VideoFitMode mode) {
    assert_not_released();
    video_fit_mode_ = mode;
}

void FakeEngine::set_subtitle_delay(std::int64_t delay_ms) {
    assert_not_released();
    subtitle_delay_ms_ = delay_ms;
}

void FakeEngine::set_audio_delay(std::int64_t delay_ms) {
    assert_not_released();
    audio_delay_ms_ = delay_ms;
}

void FakeEngine::select_track(std::string_view track_id) {
    assert_not_released();
    auto it = std::find_if(tracks_.begin(), tracks_.end(),
                           [&](const MediaTrack& t) { return t.id == track_id; });
    if (it == tracks_.end()) return;

    const auto target_type = it->type;
    for (auto& candidate : tracks_) {
        if (candidate.type == target_type) {
            candidate.selected = (candidate.id == track_id);
        }
    }
    emit(events::TracksChanged{tracks_});
}

void FakeEngine::release() {
    released_ = true;
    listeners_.clear();
}

Subscription FakeEngine::on_event(EngineEventListener listener) {
    const auto id = next_listener_id_++;
    listeners_.emplace(id, std::move(listener));
    return Subscription{[this, id]() { listeners_.erase(id); }};
}

}
