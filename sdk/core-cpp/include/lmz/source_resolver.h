#pragma once

#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <unordered_map>
#include <vector>

#include "lmz/cloud_drive_adapter.h"
#include "lmz/engine_adapter.h"
#include "lmz/source.h"

namespace lmz {

struct ResolvedSource {
    Source original_source;
    EngineSource engine_source;
    std::string content_id;
    std::string source_type;
    CloudFileMetadata metadata;

    friend bool operator==(const ResolvedSource&, const ResolvedSource&) = default;
};

struct ResolveOptions {
    std::optional<std::string> content_id;
};

class SourceResolver {
public:
    SourceResolver() = default;
    explicit SourceResolver(std::vector<std::shared_ptr<CloudDriveAdapter>> adapters);

    void register_cloud_drive_adapter(std::shared_ptr<CloudDriveAdapter> adapter);

    [[nodiscard]] ResolvedSource resolve(const Source& source,
                                         const ResolveOptions& options = {}) const;

private:
    void validate_source(const Source& source) const;
    [[nodiscard]] ResolvedSource resolve_cloud_drive_source(const CloudDriveSource& source,
                                                            const ResolveOptions& options) const;

    std::unordered_map<std::string, std::shared_ptr<CloudDriveAdapter>> cloud_drive_adapters_;
};

}
