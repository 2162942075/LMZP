#include "lmz/player_event.h"

namespace lmz {

namespace {

struct EventTypeNameVisitor {
    std::string_view operator()(const events::StateChanged&) const noexcept { return "state_changed"; }
    std::string_view operator()(const events::SourceSet&) const noexcept { return "source_set"; }
    std::string_view operator()(const events::SourceResolved&) const noexcept { return "source_resolved"; }
    std::string_view operator()(const events::EngineFallback&) const noexcept { return "engine_fallback"; }
    std::string_view operator()(const events::Prepared&) const noexcept { return "prepared"; }
    std::string_view operator()(const events::TracksChanged&) const noexcept { return "tracks_changed"; }
    std::string_view operator()(const events::FirstFrameRendered&) const noexcept { return "first_frame_rendered"; }
    std::string_view operator()(const events::ProgressChanged&) const noexcept { return "progress_changed"; }
    std::string_view operator()(const events::BufferedChanged&) const noexcept { return "buffered_changed"; }
    std::string_view operator()(const events::BufferingStart&) const noexcept { return "buffering_start"; }
    std::string_view operator()(const events::BufferingEnd&) const noexcept { return "buffering_end"; }
    std::string_view operator()(const events::SeekCompleted&) const noexcept { return "seek_completed"; }
    std::string_view operator()(const events::Ended&) const noexcept { return "ended"; }
    std::string_view operator()(const events::PictureInPictureChanged&) const noexcept { return "picture_in_picture_changed"; }
    std::string_view operator()(const events::ExternalPlaybackChanged&) const noexcept { return "external_playback_changed"; }
    std::string_view operator()(const events::SubtitleDelayChanged&) const noexcept { return "subtitle_delay_changed"; }
    std::string_view operator()(const events::AudioDelayChanged&) const noexcept { return "audio_delay_changed"; }
    std::string_view operator()(const events::ErrorEvent&) const noexcept { return "error"; }
};

}

std::string_view event_type_name(const PlayerEvent& event) noexcept {
    return std::visit(EventTypeNameVisitor{}, event);
}

}
