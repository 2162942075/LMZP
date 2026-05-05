#pragma once

#include <cstdint>
#include <memory>
#include <optional>
#include <string>
#include <unordered_map>
#include <vector>

#include "lmz/capabilities.h"
#include "lmz/engine_adapter.h"
#include "lmz/player_event.h"

namespace lmz {

struct FakeEngineOptions {
    std::int64_t duration_ms = 60'000;
    std::optional<Capabilities> capabilities;
    std::optional<std::vector<MediaTrack>> tracks;
};

class FakeEngine final : public EngineAdapter {
public:
    explicit FakeEngine(FakeEngineOptions options = {});
    ~FakeEngine() override;

    FakeEngine(const FakeEngine&) = delete;
    FakeEngine& operator=(const FakeEngine&) = delete;

    [[nodiscard]] std::string_view name() const noexcept override { return "fake"; }
    [[nodiscard]] const Capabilities& capabilities() const noexcept override { return capabilities_; }

    void prepare(const EngineSource& source) override;
    void play() override;
    void pause() override;
    void stop() override;
    void seek(std::int64_t position_ms) override;
    void set_rate(double rate) override;
    void set_volume(double volume) override;
    void set_muted(bool muted) override;
    void set_video_fit_mode(VideoFitMode mode) override;
    void set_subtitle_delay(std::int64_t delay_ms) override;
    void set_audio_delay(std::int64_t delay_ms) override;
    void select_track(std::string_view track_id) override;
    void release() override;

    [[nodiscard]] Subscription on_event(EngineEventListener listener) override;

    [[nodiscard]] bool released() const noexcept { return released_; }
    [[nodiscard]] std::int64_t position_ms() const noexcept { return position_ms_; }
    [[nodiscard]] std::int64_t duration_ms() const noexcept { return duration_ms_; }
    [[nodiscard]] const std::vector<MediaTrack>& tracks() const noexcept { return tracks_; }
    [[nodiscard]] const std::optional<EngineSource>& source() const noexcept { return source_; }

    void emit(PlayerEvent event);

private:
    void assert_not_released() const;
    void emit_progress();

    Capabilities capabilities_;
    std::vector<MediaTrack> tracks_;
    std::optional<EngineSource> source_;
    std::int64_t duration_ms_;
    std::int64_t position_ms_ = 0;
    double rate_ = 1.0;
    double volume_ = 1.0;
    bool muted_ = false;
    bool released_ = false;
    VideoFitMode video_fit_mode_ = VideoFitMode::kContain;
    std::int64_t subtitle_delay_ms_ = 0;
    std::int64_t audio_delay_ms_ = 0;

    std::uint64_t next_listener_id_ = 0;
    std::unordered_map<std::uint64_t, EngineEventListener> listeners_;
};

}
