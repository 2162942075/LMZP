#include <gtest/gtest.h>

#include <memory>
#include <string>
#include <variant>

#include "lmz/cloud_drive_adapter.h"
#include "lmz/error.h"
#include "lmz/source.h"
#include "lmz/source_resolver.h"

namespace {

using namespace lmz;

class FakeCloudAdapter : public CloudDriveAdapter {
public:
    explicit FakeCloudAdapter(std::string name) : name_(std::move(name)) {}

    std::string_view provider() const noexcept override { return name_; }

    CloudFileMetadata get_file_metadata(std::string_view file_id) override {
        CloudFileMetadata m;
        m.name = std::string{file_id};
        m.mime_type = std::string{"video/mp4"};
        m.revision = std::string{"rev-1"};
        return m;
    }

    CloudPlayableUrl get_playable_url(std::string_view file_id) override {
        CloudPlayableUrl p;
        p.url = "https://cdn.example.test/" + std::string{file_id} + ".mp4";
        p.cache_key = std::string{"cache-"} + std::string{file_id};
        return p;
    }

    std::optional<std::string> get_stable_content_id(
        const CloudFileMetadata& metadata) const override {
        if (!stable_id_) return std::nullopt;
        (void)metadata;
        return stable_id_;
    }

    std::optional<std::string> stable_id_;

private:
    std::string name_;
};

TEST(SourceTest, TypeNamesMatchJsContract) {
    EXPECT_EQ(source_type_name(Source{LocalFileSource{"/tmp/f.mp4"}}), "local_file");
    EXPECT_EQ(source_type_name(Source{RemoteUrlSource{"http://x"}}), "remote_url");
    EXPECT_EQ(source_type_name(Source{AdaptiveStreamSource{"http://m.m3u8"}}), "adaptive_stream");
    EXPECT_EQ(source_type_name(Source{CloudDriveSource{"gdrive", "id"}}), "cloud_drive");
    EXPECT_EQ(source_type_name(Source{DrmSource{}}), "drm");
}

TEST(SourceTest, ContentIdMirrorJsFormat) {
    LocalFileSource lf{"/tmp/f.mp4"};
    lf.expected_size = 1024;
    lf.last_modified = "2026-01-01";
    EXPECT_EQ(create_content_id(Source{lf}), "local:/tmp/f.mp4:1024:2026-01-01");

    RemoteUrlSource ru{"https://x/y.mp4"};
    EXPECT_EQ(create_content_id(Source{ru}), "url:https://x/y.mp4");
    ru.cache_key = "k1";
    EXPECT_EQ(create_content_id(Source{ru}), "url:k1");

    CloudDriveSource cd{"gdrive", "fid"};
    cd.account_id = "acc";
    cd.revision = "r2";
    EXPECT_EQ(create_content_id(Source{cd}), "cloud:gdrive:acc:fid:r2");
}

TEST(SourceResolverTest, ResolvesRemoteUrlAsPassThrough) {
    SourceResolver resolver;
    Source s{RemoteUrlSource{"https://x/y.mp4"}};
    auto resolved = resolver.resolve(s);
    EXPECT_EQ(resolved.source_type, "remote_url");
    EXPECT_EQ(resolved.engine_source.type, "remote_url");
    EXPECT_EQ(resolved.engine_source.uri.value_or(""), "https://x/y.mp4");
    EXPECT_EQ(resolved.content_id, "url:https://x/y.mp4");
}

TEST(SourceResolverTest, ResolveOptionsContentIdOverridesDefault) {
    SourceResolver resolver;
    ResolveOptions opts;
    opts.content_id = "explicit-id";
    auto resolved = resolver.resolve(Source{RemoteUrlSource{"https://x/y.mp4"}}, opts);
    EXPECT_EQ(resolved.content_id, "explicit-id");
}

TEST(SourceResolverTest, ValidationRejectsEmptyRequiredFields) {
    SourceResolver resolver;
    EXPECT_THROW(resolver.resolve(Source{LocalFileSource{""}}), LmzPlayerException);
    EXPECT_THROW(resolver.resolve(Source{RemoteUrlSource{""}}), LmzPlayerException);
    EXPECT_THROW(resolver.resolve(Source{AdaptiveStreamSource{""}}), LmzPlayerException);
    EXPECT_THROW(resolver.resolve(Source{CloudDriveSource{"", "id"}}), LmzPlayerException);
    EXPECT_THROW(resolver.resolve(Source{CloudDriveSource{"prov", ""}}), LmzPlayerException);
}

TEST(SourceResolverTest, CloudDriveSourceWithoutAdapterFails) {
    SourceResolver resolver;
    try {
        resolver.resolve(Source{CloudDriveSource{"unknown", "fid"}});
        FAIL() << "expected throw";
    } catch (const LmzPlayerException& ex) {
        EXPECT_EQ(ex.code(), PlayerErrorCode::kSourceNotFound);
    }
}

TEST(SourceResolverTest, CloudDriveSourceUsesAdapterToProducePlayableEngineSource) {
    auto adapter = std::make_shared<FakeCloudAdapter>("gdrive");
    SourceResolver resolver({adapter});

    auto resolved = resolver.resolve(Source{CloudDriveSource{"gdrive", "fid-42"}});

    EXPECT_EQ(resolved.source_type, "cloud_drive");
    EXPECT_EQ(resolved.engine_source.type, "remote_url");
    EXPECT_EQ(resolved.engine_source.uri.value_or(""),
              "https://cdn.example.test/fid-42.mp4");
    EXPECT_EQ(resolved.engine_source.mime_type.value_or(""), "video/mp4");
    EXPECT_EQ(resolved.metadata.revision.value_or(""), "rev-1");
    EXPECT_EQ(resolved.content_id, "cloud:gdrive::fid-42:");
}

TEST(SourceResolverTest, CloudDriveAdapterStableIdWinsOverDefault) {
    auto adapter = std::make_shared<FakeCloudAdapter>("gdrive");
    adapter->stable_id_ = "stable-42";
    SourceResolver resolver({adapter});

    auto resolved = resolver.resolve(Source{CloudDriveSource{"gdrive", "fid-42"}});
    EXPECT_EQ(resolved.content_id, "stable-42");
}

TEST(SourceResolverTest, RegisterCloudDriveAdapterRejectsNull) {
    SourceResolver resolver;
    EXPECT_THROW(resolver.register_cloud_drive_adapter(nullptr), std::invalid_argument);
}

}
