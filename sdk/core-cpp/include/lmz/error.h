#pragma once

#include <array>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>

namespace lmz {

enum class PlayerErrorCode {
    kInvalidState,
    kSourceNotFound,
    kSourcePermissionDenied,
    kSourceTokenExpired,
    kNetworkTimeout,
    kNetworkRangeUnsupported,
    kContainerUnsupported,
    kCodecUnsupported,
    kDecoderInitFailed,
    kDrmLicenseFailed,
    kDrmOutputRestricted,
    kSubtitleParseFailed,
    kAudioRenderFailed,
    kVideoRenderFailed,
    kProgressStoreFailed,
    kFeatureUnavailable,
    kUnknown
};

inline constexpr std::array<PlayerErrorCode, 17> kAllPlayerErrorCodes = {
    PlayerErrorCode::kInvalidState,
    PlayerErrorCode::kSourceNotFound,
    PlayerErrorCode::kSourcePermissionDenied,
    PlayerErrorCode::kSourceTokenExpired,
    PlayerErrorCode::kNetworkTimeout,
    PlayerErrorCode::kNetworkRangeUnsupported,
    PlayerErrorCode::kContainerUnsupported,
    PlayerErrorCode::kCodecUnsupported,
    PlayerErrorCode::kDecoderInitFailed,
    PlayerErrorCode::kDrmLicenseFailed,
    PlayerErrorCode::kDrmOutputRestricted,
    PlayerErrorCode::kSubtitleParseFailed,
    PlayerErrorCode::kAudioRenderFailed,
    PlayerErrorCode::kVideoRenderFailed,
    PlayerErrorCode::kProgressStoreFailed,
    PlayerErrorCode::kFeatureUnavailable,
    PlayerErrorCode::kUnknown
};

[[nodiscard]] std::string_view to_string(PlayerErrorCode code) noexcept;

[[nodiscard]] std::optional<PlayerErrorCode> player_error_code_from_string(std::string_view name) noexcept;

struct MediaError {
    PlayerErrorCode code = PlayerErrorCode::kUnknown;
    std::string message;
    bool retryable = false;
    std::optional<std::string> engine;
    std::optional<std::string> platform_code;
    bool fallback_available = false;

    friend bool operator==(const MediaError&, const MediaError&) = default;
};

class LmzPlayerException : public std::runtime_error {
public:
    explicit LmzPlayerException(MediaError error)
        : std::runtime_error(error.message), error_(std::move(error)) {}

    [[nodiscard]] const MediaError& error() const noexcept { return error_; }
    [[nodiscard]] PlayerErrorCode code() const noexcept { return error_.code; }
    [[nodiscard]] bool retryable() const noexcept { return error_.retryable; }
    [[nodiscard]] bool fallback_available() const noexcept { return error_.fallback_available; }

private:
    MediaError error_;
};

}
