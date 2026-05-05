#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <string_view>
#include <unordered_map>
#include <variant>

namespace lmz {

struct LocalFileSource {
    std::string uri;
    std::optional<std::string> file_id;
    std::optional<std::int64_t> expected_size;
    std::optional<std::string> last_modified;
    std::optional<std::string> mime_type;
    std::optional<std::string> container;

    friend bool operator==(const LocalFileSource&, const LocalFileSource&) = default;
};

struct RemoteUrlSource {
    std::string url;
    std::optional<std::string> mime_type;
    std::optional<std::string> container;
    std::optional<std::string> cache_key;
    std::unordered_map<std::string, std::string> headers;

    friend bool operator==(const RemoteUrlSource&, const RemoteUrlSource&) = default;
};

struct AdaptiveStreamSource {
    std::string manifest_url;
    std::optional<std::string> format;
    std::optional<std::string> mime_type;
    std::optional<std::string> cache_key;
    std::unordered_map<std::string, std::string> headers;

    friend bool operator==(const AdaptiveStreamSource&, const AdaptiveStreamSource&) = default;
};

struct CloudDriveSource {
    std::string provider;
    std::string file_id;
    std::optional<std::string> account_id;
    std::optional<std::string> revision;
    std::optional<std::string> etag;

    friend bool operator==(const CloudDriveSource&, const CloudDriveSource&) = default;
};

struct DrmSource {
    std::optional<std::string> asset_id;
    std::optional<std::string> license_url;
    std::optional<std::string> manifest_url;
    std::optional<std::string> mime_type;
    std::optional<std::string> container;
    std::optional<std::string> key_system;

    friend bool operator==(const DrmSource&, const DrmSource&) = default;
};

using Source = std::variant<
    LocalFileSource,
    RemoteUrlSource,
    AdaptiveStreamSource,
    CloudDriveSource,
    DrmSource
>;

[[nodiscard]] std::string_view source_type_name(const Source& source) noexcept;

[[nodiscard]] std::string create_content_id(const Source& source);

}
