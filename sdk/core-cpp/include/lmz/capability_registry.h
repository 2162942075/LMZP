#pragma once

#include <memory>
#include <string>
#include <vector>

#include "lmz/capabilities.h"
#include "lmz/engine_adapter.h"
#include "lmz/source_resolver.h"

namespace lmz {

struct EngineCapabilityEntry {
    std::string engine;
    Capabilities capabilities;
};

class CapabilityRegistry {
public:
    CapabilityRegistry() = default;
    explicit CapabilityRegistry(std::vector<std::shared_ptr<EngineAdapter>> engines);

    void register_engine(std::shared_ptr<EngineAdapter> engine);

    [[nodiscard]] std::vector<EngineCapabilityEntry> get_capabilities() const;

    [[nodiscard]] std::vector<std::shared_ptr<EngineAdapter>> find_compatible_engines(
        const ResolvedSource& resolved) const;

    [[nodiscard]] const std::vector<std::shared_ptr<EngineAdapter>>& engines() const noexcept {
        return engines_;
    }

    [[nodiscard]] static bool supports_source(const Capabilities& capabilities,
                                              const EngineSource& source) noexcept;

private:
    std::vector<std::shared_ptr<EngineAdapter>> engines_;
};

}
