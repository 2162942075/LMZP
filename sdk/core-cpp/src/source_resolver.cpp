#include "lmz/source_resolver.h"

#include <stdexcept>
#include <string>
#include <utility>
#include <variant>

#include "lmz/error.h"

namespace lmz {

namespace {

EngineSource to_engine_source(const LocalFileSource& s) {
    EngineSource es;
    es.type = "local_file";
    es.uri = s.uri;
    if (s.mime_type) es.mime_type = s.mime_type;
    if (s.container) es.container = s.container;
    return es;
}

EngineSource to_engine_source(const RemoteUrlSource& s) {
    EngineSource es;
    es.type = "remote_url";
    es.uri = s.url;
    if (s.mime_type) es.mime_type = s.mime_type;
    if (s.container) es.container = s.container;
    return es;
}

EngineSource to_engine_source(const AdaptiveStreamSource& s) {
    EngineSource es;
    es.type = "adaptive_stream";
    es.uri = s.manifest_url;
    if (s.mime_type) es.mime_type = s.mime_type;
    if (s.format) es.container = s.format;
    return es;
}

EngineSource to_engine_source(const DrmSource& s) {
    EngineSource es;
    es.type = "drm";
    if (s.manifest_url) es.uri = s.manifest_url;
    else if (s.license_url) es.uri = s.license_url;
    if (s.mime_type) es.mime_type = s.mime_type;
    if (s.container) es.container = s.container;
    return es;
}

}

SourceResolver::SourceResolver(std::vector<std::shared_ptr<CloudDriveAdapter>> adapters) {
    for (auto& adapter : adapters) {
        register_cloud_drive_adapter(std::move(adapter));
    }
}

void SourceResolver::register_cloud_drive_adapter(std::shared_ptr<CloudDriveAdapter> adapter) {
    if (!adapter) {
        throw std::invalid_argument("Cloud drive adapter must not be null");
    }
    cloud_drive_adapters_.emplace(std::string{adapter->provider()}, std::move(adapter));
}

void SourceResolver::validate_source(const Source& source) const {
    std::visit([](const auto& s) {
        using T = std::decay_t<decltype(s)>;
        if constexpr (std::is_same_v<T, LocalFileSource>) {
            if (s.uri.empty()) {
                throw LmzPlayerException(MediaError{
                    PlayerErrorCode::kSourceNotFound,
                    "Local file source requires uri"});
            }
        } else if constexpr (std::is_same_v<T, RemoteUrlSource>) {
            if (s.url.empty()) {
                throw LmzPlayerException(MediaError{
                    PlayerErrorCode::kSourceNotFound,
                    "Remote URL source requires url"});
            }
        } else if constexpr (std::is_same_v<T, AdaptiveStreamSource>) {
            if (s.manifest_url.empty()) {
                throw LmzPlayerException(MediaError{
                    PlayerErrorCode::kSourceNotFound,
                    "Adaptive stream source requires manifestUrl"});
            }
        } else if constexpr (std::is_same_v<T, CloudDriveSource>) {
            if (s.provider.empty() || s.file_id.empty()) {
                throw LmzPlayerException(MediaError{
                    PlayerErrorCode::kSourceNotFound,
                    "Cloud drive source requires provider and fileId"});
            }
        }
    }, source);
}

ResolvedSource SourceResolver::resolve(const Source& source,
                                      const ResolveOptions& options) const {
    validate_source(source);

    if (const auto* cloud = std::get_if<CloudDriveSource>(&source)) {
        return resolve_cloud_drive_source(*cloud, options);
    }

    ResolvedSource resolved;
    resolved.original_source = source;
    resolved.engine_source = std::visit([](const auto& s) -> EngineSource {
        using T = std::decay_t<decltype(s)>;
        if constexpr (std::is_same_v<T, CloudDriveSource>) {
            return EngineSource{};
        } else {
            return to_engine_source(s);
        }
    }, source);
    resolved.source_type = std::string{source_type_name(source)};
    resolved.content_id = options.content_id.value_or(create_content_id(source));
    return resolved;
}

ResolvedSource SourceResolver::resolve_cloud_drive_source(const CloudDriveSource& source,
                                                          const ResolveOptions& options) const {
    auto it = cloud_drive_adapters_.find(source.provider);
    if (it == cloud_drive_adapters_.end()) {
        std::string msg = "No cloud drive adapter registered for provider: ";
        msg.append(source.provider);
        throw LmzPlayerException(MediaError{
            PlayerErrorCode::kSourceNotFound,
            std::move(msg)});
    }

    auto& adapter = *it->second;
    auto metadata = adapter.get_file_metadata(source.file_id);
    auto playable = adapter.get_playable_url(source.file_id);

    EngineSource engine_source;
    engine_source.type = "remote_url";
    engine_source.uri = playable.url;
    if (metadata.mime_type) engine_source.mime_type = metadata.mime_type;

    ResolvedSource resolved;
    resolved.original_source = source;
    resolved.engine_source = std::move(engine_source);
    resolved.source_type = "cloud_drive";
    resolved.metadata = metadata;
    if (options.content_id) {
        resolved.content_id = *options.content_id;
    } else if (auto stable = adapter.get_stable_content_id(metadata)) {
        resolved.content_id = std::move(*stable);
    } else {
        resolved.content_id = create_content_id(source);
    }
    return resolved;
}

}
