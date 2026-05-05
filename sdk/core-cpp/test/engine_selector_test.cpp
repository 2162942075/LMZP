#include <gtest/gtest.h>

#include <memory>

#include "lmz/capabilities.h"
#include "lmz/engine_selector.h"
#include "lmz/error.h"
#include "lmz/fake_engine.h"
#include "lmz/source_resolver.h"

namespace {

using namespace lmz;

ResolvedSource make_resolved(const std::string& type,
                             const std::string& uri,
                             std::optional<std::string> container = std::nullopt) {
    ResolvedSource r;
    r.source_type = type;
    r.engine_source.type = type;
    r.engine_source.uri = uri;
    r.engine_source.container = std::move(container);
    return r;
}

Capabilities only(const std::vector<std::string>& containers) {
    Capabilities c;
    c.containers = containers;
    return c;
}

TEST(EngineSelectorTest, SelectReturnsFirstCompatible) {
    auto a = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, only({"mp4"})});
    auto b = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, only({"mp4", "mkv"})});
    EngineSelector selector({a, b});

    auto resolved = make_resolved("remote_url", "https://x/y.mp4");
    EXPECT_EQ(selector.select(resolved).get(), a.get());
}

TEST(EngineSelectorTest, SelectAllReturnsAllCompatibleInOrder) {
    auto a = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, only({"mp4"})});
    auto b = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, only({"mkv"})});
    auto c = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, only({"mp4", "mkv"})});
    EngineSelector selector({a, b, c});

    auto resolved = make_resolved("remote_url", "https://x/y.mp4");
    auto compatible = selector.select_all(resolved);

    ASSERT_EQ(compatible.size(), 2u);
    EXPECT_EQ(compatible[0].get(), a.get());
    EXPECT_EQ(compatible[1].get(), c.get());
}

TEST(EngineSelectorTest, SelectThrowsCodecUnsupportedWhenNoneCompatible) {
    auto a = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, only({"mp4"})});
    EngineSelector selector({a});

    auto resolved = make_resolved("remote_url", "https://x/y.flv");
    try {
        selector.select(resolved);
        FAIL() << "expected throw";
    } catch (const LmzPlayerException& ex) {
        EXPECT_EQ(ex.code(), PlayerErrorCode::kCodecUnsupported);
    }
}

TEST(EngineSelectorTest, GetCapabilitiesReportsAllRegisteredEngines) {
    auto a = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, only({"mp4"})});
    auto b = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, only({"mkv"})});
    EngineSelector selector({a, b});

    auto caps = selector.get_capabilities();
    ASSERT_EQ(caps.size(), 2u);
    EXPECT_EQ(caps[0].engine, "fake");
    EXPECT_EQ(caps[0].capabilities.containers, std::vector<std::string>{"mp4"});
    EXPECT_EQ(caps[1].capabilities.containers, std::vector<std::string>{"mkv"});
}

TEST(EngineSelectorTest, ConstructFromExternalRegistryShares) {
    auto registry = std::make_shared<CapabilityRegistry>();
    auto engine = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, only({"mp4"})});
    registry->register_engine(engine);
    EngineSelector selector(registry);

    EXPECT_EQ(&selector.registry(), registry.get());
    auto resolved = make_resolved("remote_url", "https://x/y.mp4");
    EXPECT_EQ(selector.select(resolved).get(), engine.get());
}

}
