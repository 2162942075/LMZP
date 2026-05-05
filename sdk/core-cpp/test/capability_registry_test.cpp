#include <gtest/gtest.h>

#include <memory>
#include <string>

#include "lmz/capabilities.h"
#include "lmz/capability_registry.h"
#include "lmz/engine_adapter.h"
#include "lmz/fake_engine.h"
#include "lmz/source.h"
#include "lmz/source_resolver.h"

namespace {

using namespace lmz;

ResolvedSource resolved_engine(const std::string& type,
                               const std::string& uri,
                               std::optional<std::string> container = std::nullopt) {
    ResolvedSource r;
    r.source_type = type;
    r.engine_source.type = type;
    r.engine_source.uri = uri;
    r.engine_source.container = std::move(container);
    return r;
}

Capabilities mp4_only() {
    Capabilities caps;
    caps.containers = {"mp4"};
    return caps;
}

Capabilities hls_drm() {
    Capabilities caps;
    caps.containers = {"m3u8"};
    caps.drm.widevine = true;
    return caps;
}

TEST(CapabilityRegistryTest, SupportsRemoteUrlByExtension) {
    EXPECT_TRUE(CapabilityRegistry::supports_source(
        mp4_only(), resolved_engine("remote_url", "https://x/y.mp4").engine_source));
    EXPECT_FALSE(CapabilityRegistry::supports_source(
        mp4_only(), resolved_engine("remote_url", "https://x/y.mkv").engine_source));
}

TEST(CapabilityRegistryTest, SupportsAdaptiveStreamByContainer) {
    EXPECT_TRUE(CapabilityRegistry::supports_source(
        hls_drm(), resolved_engine("adaptive_stream", "https://x/m.m3u8", "m3u8").engine_source));
    EXPECT_FALSE(CapabilityRegistry::supports_source(
        mp4_only(), resolved_engine("adaptive_stream", "https://x/m.m3u8", "m3u8").engine_source));
}

TEST(CapabilityRegistryTest, AdaptiveStreamFallsBackToExtensionInference) {
    Capabilities caps;
    caps.containers = {"m3u8"};
    EngineSource es;
    es.type = "adaptive_stream";
    es.uri = "https://x/playlist.m3u8?token=abc";
    EXPECT_TRUE(CapabilityRegistry::supports_source(caps, es));
}

TEST(CapabilityRegistryTest, DrmRequiresAnyDrmCapability) {
    EngineSource drm_src;
    drm_src.type = "drm";
    EXPECT_FALSE(CapabilityRegistry::supports_source(mp4_only(), drm_src));
    EXPECT_TRUE(CapabilityRegistry::supports_source(hls_drm(), drm_src));
}

TEST(CapabilityRegistryTest, UnknownExtensionReturnsTrueForOpenContainerSet) {
    Capabilities open_caps;
    EngineSource es;
    es.type = "remote_url";
    es.uri = "https://x/file";
    EXPECT_TRUE(CapabilityRegistry::supports_source(open_caps, es));
}

TEST(CapabilityRegistryTest, FindCompatibleEnginesFiltersByCapabilities) {
    auto e_mp4 = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, mp4_only()});
    auto e_hls = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, hls_drm()});
    CapabilityRegistry registry({e_mp4, e_hls});

    auto resolved_mp4 = resolved_engine("remote_url", "https://x/y.mp4");
    auto compat = registry.find_compatible_engines(resolved_mp4);
    ASSERT_EQ(compat.size(), 1u);
    EXPECT_EQ(compat[0]->name(), std::string_view{"fake"});
    EXPECT_EQ(compat[0].get(), e_mp4.get());

    auto resolved_hls = resolved_engine("adaptive_stream", "https://x/m.m3u8", "m3u8");
    auto compat_hls = registry.find_compatible_engines(resolved_hls);
    ASSERT_EQ(compat_hls.size(), 1u);
    EXPECT_EQ(compat_hls[0].get(), e_hls.get());
}

TEST(CapabilityRegistryTest, GetCapabilitiesReturnsEngineNameAndCaps) {
    auto engine = std::make_shared<FakeEngine>(FakeEngineOptions{60'000, mp4_only()});
    CapabilityRegistry registry({engine});

    auto entries = registry.get_capabilities();
    ASSERT_EQ(entries.size(), 1u);
    EXPECT_EQ(entries[0].engine, "fake");
    EXPECT_EQ(entries[0].capabilities, mp4_only());
}

TEST(CapabilityRegistryTest, RegisterEngineRejectsNull) {
    CapabilityRegistry registry;
    EXPECT_THROW(registry.register_engine(nullptr), std::invalid_argument);
}

}
