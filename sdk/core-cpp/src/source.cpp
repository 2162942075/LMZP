#include "lmz/source.h"

#include <string>
#include <variant>

namespace lmz {

std::string_view source_type_name(const Source& source) noexcept {
    return std::visit([](const auto& s) -> std::string_view {
        using T = std::decay_t<decltype(s)>;
        if constexpr (std::is_same_v<T, LocalFileSource>) return "local_file";
        else if constexpr (std::is_same_v<T, RemoteUrlSource>) return "remote_url";
        else if constexpr (std::is_same_v<T, AdaptiveStreamSource>) return "adaptive_stream";
        else if constexpr (std::is_same_v<T, CloudDriveSource>) return "cloud_drive";
        else if constexpr (std::is_same_v<T, DrmSource>) return "drm";
        else return "unknown";
    }, source);
}

namespace {

std::string opt_or_empty(const std::optional<std::string>& value) {
    return value.value_or(std::string{});
}

std::string opt_or_empty(const std::optional<std::int64_t>& value) {
    return value.has_value() ? std::to_string(*value) : std::string{};
}

}

std::string create_content_id(const Source& source) {
    return std::visit([](const auto& s) -> std::string {
        using T = std::decay_t<decltype(s)>;
        if constexpr (std::is_same_v<T, LocalFileSource>) {
            std::string id = "local:";
            id.append(s.file_id.value_or(s.uri));
            id.push_back(':');
            id.append(opt_or_empty(s.expected_size));
            id.push_back(':');
            id.append(opt_or_empty(s.last_modified));
            return id;
        } else if constexpr (std::is_same_v<T, RemoteUrlSource>) {
            std::string id = "url:";
            id.append(s.cache_key.value_or(s.url));
            return id;
        } else if constexpr (std::is_same_v<T, AdaptiveStreamSource>) {
            std::string id = "stream:";
            id.append(s.cache_key.value_or(s.manifest_url));
            return id;
        } else if constexpr (std::is_same_v<T, CloudDriveSource>) {
            std::string id = "cloud:";
            id.append(s.provider);
            id.push_back(':');
            id.append(opt_or_empty(s.account_id));
            id.push_back(':');
            id.append(s.file_id);
            id.push_back(':');
            if (s.revision) id.append(*s.revision);
            else if (s.etag) id.append(*s.etag);
            return id;
        } else if constexpr (std::is_same_v<T, DrmSource>) {
            std::string id = "drm:";
            if (s.asset_id) id.append(*s.asset_id);
            else if (s.license_url) id.append(*s.license_url);
            else id.append("unknown");
            return id;
        } else {
            return "unknown";
        }
    }, source);
}

}
