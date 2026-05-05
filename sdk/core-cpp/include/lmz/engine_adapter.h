#pragma once

#include <cstdint>
#include <functional>
#include <memory>
#include <optional>
#include <string>

#include "lmz/capabilities.h"
#include "lmz/player_event.h"
#include "lmz/subscription.h"

namespace lmz {

struct EngineSource {
    std::string type;
    std::optional<std::string> uri;
    std::optional<std::string> mime_type;
    std::optional<std::string> container;

    friend bool operator==(const EngineSource&, const EngineSource&) = default;
};

enum class VideoFitMode {
    kContain,
    kCover,
    kFill,
    kStretch
};

using EngineEventListener = std::function<void(const PlayerEvent&)>;

class EngineAdapter {
public:
    virtual ~EngineAdapter() = default;

    [[nodiscard]] virtual std::string_view name() const noexcept = 0;

    [[nodiscard]] virtual const Capabilities& capabilities() const noexcept = 0;

    virtual void prepare(const EngineSource& source) = 0;
    virtual void play() = 0;
    virtual void pause() = 0;
    virtual void stop() = 0;
    virtual void seek(std::int64_t position_ms) = 0;
    virtual void set_rate(double rate) = 0;
    virtual void set_volume(double volume) = 0;
    virtual void set_muted(bool muted) = 0;
    virtual void set_video_fit_mode(VideoFitMode mode) = 0;
    virtual void set_subtitle_delay(std::int64_t delay_ms) = 0;
    virtual void set_audio_delay(std::int64_t delay_ms) = 0;
    virtual void select_track(std::string_view track_id) = 0;
    virtual void release() = 0;

    [[nodiscard]] virtual Subscription on_event(EngineEventListener listener) = 0;
};

}
