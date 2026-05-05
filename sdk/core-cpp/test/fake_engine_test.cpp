#include <gtest/gtest.h>

#include <string>
#include <vector>

#include "lmz/fake_engine.h"

namespace {

class FakeEngineTest : public ::testing::Test {
protected:
    lmz::FakeEngine engine_{lmz::FakeEngineOptions{120'000}};
    std::vector<std::string> event_types_;
    std::vector<lmz::PlayerEvent> events_;
    lmz::Subscription subscription_;

    void SetUp() override {
        subscription_ = engine_.on_event([this](const lmz::PlayerEvent& event) {
            event_types_.emplace_back(lmz::event_type_name(event));
            events_.push_back(event);
        });
    }
};

TEST_F(FakeEngineTest, IdentitiesMatchJsContract) {
    EXPECT_EQ(engine_.name(), "fake");
    EXPECT_FALSE(engine_.released());
    EXPECT_EQ(engine_.duration_ms(), 120'000);
    ASSERT_EQ(engine_.tracks().size(), 3u);
    EXPECT_EQ(engine_.tracks()[0].id, "v-1080p");
    EXPECT_EQ(engine_.tracks()[1].id, "a-main");
    EXPECT_EQ(engine_.tracks()[2].id, "s-off");
}

TEST_F(FakeEngineTest, DefaultCapabilitiesMirrorJsDefaults) {
    const auto& caps = engine_.capabilities();
    EXPECT_TRUE(caps.supports_container("mp4"));
    EXPECT_TRUE(caps.supports_video_codec("hevc"));
    EXPECT_TRUE(caps.supports_audio_codec("flac"));
    EXPECT_TRUE(caps.supports_subtitle_format("ass"));
    EXPECT_TRUE(caps.hdr.hdr10);
    EXPECT_TRUE(caps.features.pip);
    EXPECT_FALSE(caps.features.cast);
    EXPECT_FALSE(caps.drm.any());
}

TEST_F(FakeEngineTest, PrepareEmitsPreparedThenTracksChanged) {
    engine_.prepare(lmz::EngineSource{"remote_url", std::string{"https://example/movie.mp4"}});
    ASSERT_EQ(event_types_.size(), 2u);
    EXPECT_EQ(event_types_[0], "prepared");
    EXPECT_EQ(event_types_[1], "tracks_changed");

    const auto& prepared = std::get<lmz::events::Prepared>(events_[0]);
    EXPECT_EQ(prepared.duration_ms.value_or(0), 120'000);

    const auto& tracks = std::get<lmz::events::TracksChanged>(events_[1]);
    EXPECT_EQ(tracks.tracks.size(), 3u);

    ASSERT_TRUE(engine_.source().has_value());
    EXPECT_EQ(engine_.source()->type, "remote_url");
    EXPECT_EQ(engine_.source()->uri.value_or(""), "https://example/movie.mp4");
}

TEST_F(FakeEngineTest, PlayEmitsFirstFrameRendered) {
    engine_.play();
    ASSERT_EQ(event_types_.size(), 1u);
    EXPECT_EQ(event_types_[0], "first_frame_rendered");
    const auto& first_frame = std::get<lmz::events::FirstFrameRendered>(events_[0]);
    EXPECT_EQ(first_frame.render_time_ms, 1);
}

TEST_F(FakeEngineTest, SeekClampsAndEmitsSeekThenProgress) {
    engine_.seek(60'000);
    ASSERT_EQ(event_types_.size(), 2u);
    EXPECT_EQ(event_types_[0], "seek_completed");
    EXPECT_EQ(event_types_[1], "progress_changed");
    EXPECT_EQ(engine_.position_ms(), 60'000);

    event_types_.clear();
    events_.clear();

    engine_.seek(999'999);
    EXPECT_EQ(engine_.position_ms(), 120'000);
    engine_.seek(-500);
    EXPECT_EQ(engine_.position_ms(), 0);
}

TEST_F(FakeEngineTest, StopResetsPosition) {
    engine_.seek(45'000);
    engine_.stop();
    EXPECT_EQ(engine_.position_ms(), 0);
}

TEST_F(FakeEngineTest, SelectTrackUpdatesSelectionAndEmits) {
    auto custom = engine_.tracks();
    custom.push_back(lmz::MediaTrack{"a-commentary", lmz::TrackType::kAudio, "Commentary",
                                     std::string{"en"}, std::nullopt, std::nullopt,
                                     std::nullopt, 2, false});

    lmz::FakeEngineOptions options;
    options.tracks = custom;
    lmz::FakeEngine engine{options};

    std::vector<std::string> types;
    auto sub = engine.on_event([&](const lmz::PlayerEvent& event) {
        types.emplace_back(lmz::event_type_name(event));
    });

    engine.select_track("a-commentary");
    ASSERT_EQ(types.size(), 1u);
    EXPECT_EQ(types[0], "tracks_changed");

    const auto& after = engine.tracks();
    EXPECT_FALSE(after[1].selected);
    EXPECT_TRUE(after[3].selected);
    EXPECT_TRUE(after[0].selected);
}

TEST_F(FakeEngineTest, SelectTrackIgnoresUnknownId) {
    engine_.select_track("does-not-exist");
    EXPECT_TRUE(event_types_.empty());
}

TEST_F(FakeEngineTest, SettersStoreValuesWithoutEmittingEvents) {
    engine_.set_rate(1.5);
    engine_.set_volume(0.25);
    engine_.set_muted(true);
    engine_.set_video_fit_mode(lmz::VideoFitMode::kCover);
    engine_.set_subtitle_delay(250);
    engine_.set_audio_delay(-100);
    EXPECT_TRUE(event_types_.empty());
}

TEST_F(FakeEngineTest, SubscriptionUnsubscribeStopsEvents) {
    subscription_.unsubscribe();
    engine_.play();
    EXPECT_TRUE(event_types_.empty());
}

TEST_F(FakeEngineTest, ReleaseClearsListenersAndBlocksFurtherCalls) {
    engine_.release();
    EXPECT_TRUE(engine_.released());
    EXPECT_THROW(engine_.play(), std::runtime_error);
    EXPECT_THROW(engine_.prepare(lmz::EngineSource{"remote_url"}), std::runtime_error);
}

TEST_F(FakeEngineTest, EndToEndPlaybackProducesExpectedEventSequence) {
    engine_.prepare(lmz::EngineSource{"remote_url", std::string{"https://example/v.mp4"}});
    engine_.play();
    engine_.seek(30'000);
    engine_.emit(lmz::events::Ended{30'000, 120'000});

    ASSERT_EQ(event_types_.size(), 6u);
    EXPECT_EQ(event_types_[0], "prepared");
    EXPECT_EQ(event_types_[1], "tracks_changed");
    EXPECT_EQ(event_types_[2], "first_frame_rendered");
    EXPECT_EQ(event_types_[3], "seek_completed");
    EXPECT_EQ(event_types_[4], "progress_changed");
    EXPECT_EQ(event_types_[5], "ended");

    const auto& ended = std::get<lmz::events::Ended>(events_[5]);
    EXPECT_EQ(ended.position_ms.value_or(-1), 30'000);
    EXPECT_EQ(ended.duration_ms.value_or(-1), 120'000);
}

}
