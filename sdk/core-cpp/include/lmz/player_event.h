#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <variant>
#include <vector>

#include "lmz/error.h"
#include "lmz/player_state.h"

namespace lmz {

enum class TrackType {
    kVideo,
    kAudio,
    kSubtitle
};

struct MediaTrack {
    std::string id;
    TrackType type = TrackType::kVideo;
    std::string label;
    std::optional<std::string> language;
    std::optional<std::string> codec;
    std::optional<std::int32_t> width;
    std::optional<std::int32_t> height;
    std::optional<std::int32_t> channels;
    bool selected = false;

    friend bool operator==(const MediaTrack&, const MediaTrack&) = default;
};

namespace events {

struct StateChanged {
    PlayerState previous_state = PlayerState::kIdle;
    PlayerState state = PlayerState::kIdle;
    friend bool operator==(const StateChanged&, const StateChanged&) = default;
};

struct SourceResolved {
    std::string source_type;
    std::optional<std::string> content_id;
    friend bool operator==(const SourceResolved&, const SourceResolved&) = default;
};

struct Prepared {
    std::optional<std::int64_t> duration_ms;
    friend bool operator==(const Prepared&, const Prepared&) = default;
};

struct TracksChanged {
    std::vector<MediaTrack> tracks;
    friend bool operator==(const TracksChanged&, const TracksChanged&) = default;
};

struct FirstFrameRendered {
    std::int64_t render_time_ms = 0;
    friend bool operator==(const FirstFrameRendered&, const FirstFrameRendered&) = default;
};

struct ProgressChanged {
    std::int64_t position_ms = 0;
    std::optional<std::int64_t> duration_ms;
    friend bool operator==(const ProgressChanged&, const ProgressChanged&) = default;
};

struct BufferedChanged {
    std::optional<std::int64_t> buffered_position_ms;
    std::optional<std::int64_t> duration_ms;
    friend bool operator==(const BufferedChanged&, const BufferedChanged&) = default;
};

struct BufferingStart {
    friend bool operator==(const BufferingStart&, const BufferingStart&) = default;
};

struct BufferingEnd {
    friend bool operator==(const BufferingEnd&, const BufferingEnd&) = default;
};

struct SeekCompleted {
    std::int64_t position_ms = 0;
    friend bool operator==(const SeekCompleted&, const SeekCompleted&) = default;
};

struct Ended {
    std::optional<std::int64_t> position_ms;
    std::optional<std::int64_t> duration_ms;
    friend bool operator==(const Ended&, const Ended&) = default;
};

struct PictureInPictureChanged {
    bool active = false;
    friend bool operator==(const PictureInPictureChanged&, const PictureInPictureChanged&) = default;
};

struct ExternalPlaybackChanged {
    std::optional<std::string> session_id;
    std::optional<std::string> target_kind;
    friend bool operator==(const ExternalPlaybackChanged&, const ExternalPlaybackChanged&) = default;
};

struct SubtitleDelayChanged {
    std::int64_t delay_ms = 0;
    friend bool operator==(const SubtitleDelayChanged&, const SubtitleDelayChanged&) = default;
};

struct AudioDelayChanged {
    std::int64_t delay_ms = 0;
    friend bool operator==(const AudioDelayChanged&, const AudioDelayChanged&) = default;
};

struct ErrorEvent {
    MediaError error;
    friend bool operator==(const ErrorEvent&, const ErrorEvent&) = default;
};

struct SourceSet {
    std::string source_type;
    std::optional<std::string> content_id;
    friend bool operator==(const SourceSet&, const SourceSet&) = default;
};

struct EngineFallback {
    std::string from_engine;
    MediaError error;
    friend bool operator==(const EngineFallback&, const EngineFallback&) = default;
};

}

using PlayerEvent = std::variant<
    events::StateChanged,
    events::SourceSet,
    events::SourceResolved,
    events::EngineFallback,
    events::Prepared,
    events::TracksChanged,
    events::FirstFrameRendered,
    events::ProgressChanged,
    events::BufferedChanged,
    events::BufferingStart,
    events::BufferingEnd,
    events::SeekCompleted,
    events::Ended,
    events::PictureInPictureChanged,
    events::ExternalPlaybackChanged,
    events::SubtitleDelayChanged,
    events::AudioDelayChanged,
    events::ErrorEvent
>;

[[nodiscard]] std::string_view event_type_name(const PlayerEvent& event) noexcept;

}
