#include "lmz/engine_selector.h"

#include <string>
#include <utility>

#include "lmz/error.h"

namespace lmz {

EngineSelector::EngineSelector(std::vector<std::shared_ptr<EngineAdapter>> engines)
    : registry_(std::make_shared<CapabilityRegistry>(std::move(engines))) {}

EngineSelector::EngineSelector(std::shared_ptr<CapabilityRegistry> registry)
    : registry_(std::move(registry)) {
    if (!registry_) {
        registry_ = std::make_shared<CapabilityRegistry>();
    }
}

std::shared_ptr<EngineAdapter> EngineSelector::select(const ResolvedSource& resolved) const {
    auto compatible = select_all(resolved);
    return compatible.front();
}

std::vector<std::shared_ptr<EngineAdapter>> EngineSelector::select_all(
    const ResolvedSource& resolved) const {
    auto compatible = registry_->find_compatible_engines(resolved);
    if (compatible.empty()) {
        std::string msg = "No compatible engine found for source type: ";
        msg.append(resolved.engine_source.type);
        throw LmzPlayerException(MediaError{
            PlayerErrorCode::kCodecUnsupported,
            std::move(msg)});
    }
    return compatible;
}

std::vector<EngineCapabilityEntry> EngineSelector::get_capabilities() const {
    return registry_->get_capabilities();
}

}
