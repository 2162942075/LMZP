#include "lmz/error.h"

#include <array>

namespace lmz {

namespace {

struct CodeName {
    PlayerErrorCode code;
    std::string_view name;
};

constexpr std::array<CodeName, 17> kCodeNames = {{
    {PlayerErrorCode::kInvalidState, "INVALID_STATE"},
    {PlayerErrorCode::kSourceNotFound, "SOURCE_NOT_FOUND"},
    {PlayerErrorCode::kSourcePermissionDenied, "SOURCE_PERMISSION_DENIED"},
    {PlayerErrorCode::kSourceTokenExpired, "SOURCE_TOKEN_EXPIRED"},
    {PlayerErrorCode::kNetworkTimeout, "NETWORK_TIMEOUT"},
    {PlayerErrorCode::kNetworkRangeUnsupported, "NETWORK_RANGE_UNSUPPORTED"},
    {PlayerErrorCode::kContainerUnsupported, "CONTAINER_UNSUPPORTED"},
    {PlayerErrorCode::kCodecUnsupported, "CODEC_UNSUPPORTED"},
    {PlayerErrorCode::kDecoderInitFailed, "DECODER_INIT_FAILED"},
    {PlayerErrorCode::kDrmLicenseFailed, "DRM_LICENSE_FAILED"},
    {PlayerErrorCode::kDrmOutputRestricted, "DRM_OUTPUT_RESTRICTED"},
    {PlayerErrorCode::kSubtitleParseFailed, "SUBTITLE_PARSE_FAILED"},
    {PlayerErrorCode::kAudioRenderFailed, "AUDIO_RENDER_FAILED"},
    {PlayerErrorCode::kVideoRenderFailed, "VIDEO_RENDER_FAILED"},
    {PlayerErrorCode::kProgressStoreFailed, "PROGRESS_STORE_FAILED"},
    {PlayerErrorCode::kFeatureUnavailable, "FEATURE_UNAVAILABLE"},
    {PlayerErrorCode::kUnknown, "UNKNOWN"}
}};

}

std::string_view to_string(PlayerErrorCode code) noexcept {
    for (const auto& entry : kCodeNames) {
        if (entry.code == code) {
            return entry.name;
        }
    }
    return "UNKNOWN";
}

std::optional<PlayerErrorCode> player_error_code_from_string(std::string_view name) noexcept {
    for (const auto& entry : kCodeNames) {
        if (entry.name == name) {
            return entry.code;
        }
    }
    return std::nullopt;
}

}
