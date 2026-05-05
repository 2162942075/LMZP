#pragma once

#include <algorithm>
#include <string>
#include <vector>

namespace lmz {

struct HdrCapabilities {
    bool hdr10 = false;
    bool hlg = false;
    bool dolby_vision = false;
    bool tone_mapping = false;

    friend bool operator==(const HdrCapabilities&, const HdrCapabilities&) = default;
};

struct DrmCapabilities {
    bool widevine = false;
    bool fairplay = false;
    bool playready = false;
    bool offline_license = false;

    [[nodiscard]] bool any() const noexcept {
        return widevine || fairplay || playready || offline_license;
    }

    friend bool operator==(const DrmCapabilities&, const DrmCapabilities&) = default;
};

struct FeatureCapabilities {
    bool pip = false;
    bool cast = false;
    bool air_play = false;
    bool background_playback = false;
    bool lock_screen_controls = false;
    bool external_display = false;
    bool screenshots = false;
    bool frame_step = false;
    bool thumbnails = false;

    friend bool operator==(const FeatureCapabilities&, const FeatureCapabilities&) = default;
};

struct Capabilities {
    std::vector<std::string> containers;
    std::vector<std::string> video_codecs;
    std::vector<std::string> audio_codecs;
    std::vector<std::string> subtitle_formats;
    HdrCapabilities hdr;
    DrmCapabilities drm;
    FeatureCapabilities features;

    [[nodiscard]] bool supports_container(std::string_view name) const noexcept {
        if (name.empty()) return true;
        return std::any_of(containers.begin(), containers.end(),
                           [&](const std::string& c) { return c == name; });
    }

    [[nodiscard]] bool supports_video_codec(std::string_view name) const noexcept {
        return std::any_of(video_codecs.begin(), video_codecs.end(),
                           [&](const std::string& c) { return c == name; });
    }

    [[nodiscard]] bool supports_audio_codec(std::string_view name) const noexcept {
        return std::any_of(audio_codecs.begin(), audio_codecs.end(),
                           [&](const std::string& c) { return c == name; });
    }

    [[nodiscard]] bool supports_subtitle_format(std::string_view name) const noexcept {
        return std::any_of(subtitle_formats.begin(), subtitle_formats.end(),
                           [&](const std::string& f) { return f == name; });
    }

    friend bool operator==(const Capabilities&, const Capabilities&) = default;
};

}
