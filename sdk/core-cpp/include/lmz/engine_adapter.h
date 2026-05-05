#pragma once

#include <cstdint>
#include <functional>
#include <memory>
#include <optional>
#include <string>

#include "lmz/capabilities.h"
#include "lmz/player_event.h"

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

class Subscription {
public:
    Subscription() = default;
    explicit Subscription(std::function<void()> unsubscribe)
        : unsubscribe_(std::move(unsubscribe)) {}

    Subscription(const Subscription&) = delete;
    Subscription& operator=(const Subscription&) = delete;

    Subscription(Subscription&& other) noexcept
        : unsubscribe_(std::move(other.unsubscribe_)) {
        other.unsubscribe_ = nullptr;
    }

    Subscription& operator=(Subscription&& other) noexcept {
        if (this != &other) {
            unsubscribe_ = std::move(other.unsubscribe_);
            other.unsubscribe_ = nullptr;
        }
        return *this;
    }

    ~Subscription() = default;

    void unsubscribe() {
        if (unsubscribe_) {
            auto fn = std::move(unsubscribe_);
            unsubscribe_ = nullptr;
            fn();
        }
    }

    [[nodiscard]] bool active() const noexcept { return static_cast<bool>(unsubscribe_); }

private:
    std::function<void()> unsubscribe_;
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
