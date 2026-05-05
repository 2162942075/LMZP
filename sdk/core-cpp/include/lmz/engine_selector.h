#pragma once

#include <memory>
#include <vector>

#include "lmz/capability_registry.h"
#include "lmz/engine_adapter.h"
#include "lmz/source_resolver.h"

namespace lmz {

class EngineSelector {
public:
    EngineSelector() = default;
    explicit EngineSelector(std::vector<std::shared_ptr<EngineAdapter>> engines);
    explicit EngineSelector(std::shared_ptr<CapabilityRegistry> registry);

    [[nodiscard]] std::shared_ptr<EngineAdapter> select(const ResolvedSource& resolved) const;

    [[nodiscard]] std::vector<std::shared_ptr<EngineAdapter>> select_all(
        const ResolvedSource& resolved) const;

    [[nodiscard]] std::vector<EngineCapabilityEntry> get_capabilities() const;

    [[nodiscard]] const CapabilityRegistry& registry() const noexcept { return *registry_; }

private:
    std::shared_ptr<CapabilityRegistry> registry_;
};

}
