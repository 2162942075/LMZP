#include "lmz/capability_registry.h"

#include <algorithm>
#include <cctype>
#include <optional>
#include <stdexcept>
#include <string>
#include <utility>

namespace lmz {

namespace {

std::string to_lower(std::string_view value) {
    std::string out;
    out.reserve(value.size());
    for (char c : value) {
        out.push_back(static_cast<char>(std::tolower(static_cast<unsigned char>(c))));
    }
    return out;
}

std::optional<std::string> infer_extension(const EngineSource& source) {
    if (!source.uri || source.uri->empty()) return std::nullopt;
    const auto& uri = *source.uri;

    auto end = uri.size();
    if (auto q = uri.find_first_of("?#"); q != std::string::npos) end = q;

    auto dot = uri.find_last_of('.', end == 0 ? std::string::npos : end - 1);
    if (dot == std::string::npos || dot >= end - 1) return std::nullopt;

    auto ext = uri.substr(dot + 1, end - dot - 1);
    for (char c : ext) {
        const auto u = static_cast<unsigned char>(c);
        if (!std::isalnum(u)) return std::nullopt;
    }
    return to_lower(ext);
}

bool supports_container(const Capabilities& capabilities, std::string_view container) {
    if (container.empty()) return true;
    if (capabilities.containers.empty()) return true;
    const auto needle = to_lower(container);
    return std::find(capabilities.containers.begin(), capabilities.containers.end(), needle)
           != capabilities.containers.end();
}

}

CapabilityRegistry::CapabilityRegistry(std::vector<std::shared_ptr<EngineAdapter>> engines) {
    engines_.reserve(engines.size());
    for (auto& engine : engines) {
        register_engine(std::move(engine));
    }
}

void CapabilityRegistry::register_engine(std::shared_ptr<EngineAdapter> engine) {
    if (!engine) {
        throw std::invalid_argument("Engine must not be null");
    }
    engines_.push_back(std::move(engine));
}

std::vector<EngineCapabilityEntry> CapabilityRegistry::get_capabilities() const {
    std::vector<EngineCapabilityEntry> result;
    result.reserve(engines_.size());
    for (const auto& engine : engines_) {
        result.push_back({std::string{engine->name()}, engine->capabilities()});
    }
    return result;
}

std::vector<std::shared_ptr<EngineAdapter>> CapabilityRegistry::find_compatible_engines(
    const ResolvedSource& resolved) const {
    std::vector<std::shared_ptr<EngineAdapter>> result;
    for (const auto& engine : engines_) {
        if (supports_source(engine->capabilities(), resolved.engine_source)) {
            result.push_back(engine);
        }
    }
    return result;
}

bool CapabilityRegistry::supports_source(const Capabilities& capabilities,
                                         const EngineSource& source) noexcept {
    if (source.type == "drm") {
        return capabilities.drm.any();
    }

    if (source.type == "adaptive_stream") {
        if (source.container && supports_container(capabilities, *source.container)) return true;
        if (auto ext = infer_extension(source)) {
            return supports_container(capabilities, *ext);
        }
        return false;
    }

    if (auto ext = infer_extension(source)) {
        return supports_container(capabilities, *ext);
    }
    return true;
}

}
