#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <string_view>
#include <unordered_map>

namespace lmz {

struct CloudFileMetadata {
    std::optional<std::string> name;
    std::optional<std::string> mime_type;
    std::optional<std::int64_t> size;
    std::optional<std::string> revision;
    std::optional<std::string> etag;
    std::unordered_map<std::string, std::string> extras;

    friend bool operator==(const CloudFileMetadata&, const CloudFileMetadata&) = default;
};

struct CloudPlayableUrl {
    std::string url;
    std::unordered_map<std::string, std::string> headers;
    std::optional<std::string> cache_key;

    friend bool operator==(const CloudPlayableUrl&, const CloudPlayableUrl&) = default;
};

class CloudDriveAdapter {
public:
    virtual ~CloudDriveAdapter() = default;

    [[nodiscard]] virtual std::string_view provider() const noexcept = 0;

    [[nodiscard]] virtual CloudFileMetadata get_file_metadata(std::string_view file_id) = 0;

    [[nodiscard]] virtual CloudPlayableUrl get_playable_url(std::string_view file_id) = 0;

    [[nodiscard]] virtual std::optional<std::string> get_stable_content_id(
        const CloudFileMetadata& metadata) const {
        (void)metadata;
        return std::nullopt;
    }
};

}
