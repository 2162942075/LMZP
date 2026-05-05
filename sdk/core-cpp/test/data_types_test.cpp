#include <gtest/gtest.h>

#include <set>
#include <string_view>

#include "lmz/capabilities.h"
#include "lmz/error.h"
#include "lmz/player_event.h"
#include "lmz/player_state.h"

namespace {

TEST(PlayerStateTest, ToStringRoundTrip) {
    for (auto state : lmz::kAllPlayerStates) {
        const auto name = lmz::to_string(state);
        EXPECT_FALSE(name.empty());
        const auto parsed = lmz::player_state_from_string(name);
        ASSERT_TRUE(parsed.has_value()) << name;
        EXPECT_EQ(*parsed, state);
    }
}

TEST(PlayerStateTest, ToStringNamesAreUnique) {
    std::set<std::string_view> seen;
    for (auto state : lmz::kAllPlayerStates) {
        EXPECT_TRUE(seen.insert(lmz::to_string(state)).second);
    }
}

TEST(PlayerStateTest, FromStringReturnsNulloptForUnknown) {
    EXPECT_FALSE(lmz::player_state_from_string("not_a_state").has_value());
}

TEST(PlayerStateTest, AllowedTransitionsMirrorJsContract) {
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kIdle, lmz::PlayerState::kResolvingSource));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kIdle, lmz::PlayerState::kPreparing));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kResolvingSource, lmz::PlayerState::kPreparing));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kPreparing, lmz::PlayerState::kReady));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kReady, lmz::PlayerState::kPlaying));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kPlaying, lmz::PlayerState::kBuffering));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kBuffering, lmz::PlayerState::kPlaying));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kPlaying, lmz::PlayerState::kEnded));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kFailed, lmz::PlayerState::kIdle));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kPaused, lmz::PlayerState::kPaused));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kPlaying, lmz::PlayerState::kReady));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kPaused, lmz::PlayerState::kReady));
    EXPECT_TRUE(lmz::can_transition(lmz::PlayerState::kBuffering, lmz::PlayerState::kReady));
}

TEST(PlayerStateTest, RejectsForbiddenTransitions) {
    EXPECT_FALSE(lmz::can_transition(lmz::PlayerState::kIdle, lmz::PlayerState::kPlaying));
    EXPECT_FALSE(lmz::can_transition(lmz::PlayerState::kReleased, lmz::PlayerState::kIdle));
    EXPECT_FALSE(lmz::can_transition(lmz::PlayerState::kReleased, lmz::PlayerState::kPlaying));
    EXPECT_FALSE(lmz::can_transition(lmz::PlayerState::kFailed, lmz::PlayerState::kPlaying));
    EXPECT_FALSE(lmz::can_transition(lmz::PlayerState::kEnded, lmz::PlayerState::kIdle));
}

TEST(PlayerErrorCodeTest, ToStringRoundTrip) {
    for (auto code : lmz::kAllPlayerErrorCodes) {
        const auto name = lmz::to_string(code);
        EXPECT_FALSE(name.empty());
        const auto parsed = lmz::player_error_code_from_string(name);
        ASSERT_TRUE(parsed.has_value()) << name;
        EXPECT_EQ(*parsed, code);
    }
}

TEST(PlayerErrorCodeTest, NamesAreScreamingSnakeCase) {
    EXPECT_EQ(lmz::to_string(lmz::PlayerErrorCode::kInvalidState), "INVALID_STATE");
    EXPECT_EQ(lmz::to_string(lmz::PlayerErrorCode::kFeatureUnavailable), "FEATURE_UNAVAILABLE");
    EXPECT_EQ(lmz::to_string(lmz::PlayerErrorCode::kCodecUnsupported), "CODEC_UNSUPPORTED");
    EXPECT_EQ(lmz::to_string(lmz::PlayerErrorCode::kUnknown), "UNKNOWN");
}

TEST(MediaErrorTest, EqualityAndCopyValueSemantics) {
    lmz::MediaError lhs{lmz::PlayerErrorCode::kCodecUnsupported, "no decoder", false,
                        std::string{"web-html"}, std::string{"NS_ERROR"}, true};
    auto rhs = lhs;
    EXPECT_EQ(lhs, rhs);
    rhs.retryable = true;
    EXPECT_NE(lhs, rhs);
}

TEST(LmzPlayerExceptionTest, CarriesMediaErrorPayload) {
    lmz::MediaError err{lmz::PlayerErrorCode::kFeatureUnavailable, "pip not supported"};
    err.engine = "fake";
    try {
        throw lmz::LmzPlayerException(err);
    } catch (const lmz::LmzPlayerException& ex) {
        EXPECT_EQ(ex.code(), lmz::PlayerErrorCode::kFeatureUnavailable);
        EXPECT_FALSE(ex.retryable());
        EXPECT_FALSE(ex.fallback_available());
        EXPECT_EQ(ex.error().engine.value_or(""), "fake");
        EXPECT_STREQ(ex.what(), "pip not supported");
    }
}

TEST(CapabilitiesTest, DefaultIsEmpty) {
    lmz::Capabilities caps;
    EXPECT_TRUE(caps.containers.empty());
    EXPECT_FALSE(caps.drm.any());
    EXPECT_FALSE(caps.features.pip);
    EXPECT_FALSE(caps.supports_video_codec("h264"));
}

TEST(CapabilitiesTest, ContainerAndCodecLookups) {
    lmz::Capabilities caps;
    caps.containers = {"mp4", "webm"};
    caps.video_codecs = {"h264", "av1"};
    caps.audio_codecs = {"aac"};
    caps.subtitle_formats = {"vtt"};
    caps.features.pip = true;
    caps.drm.widevine = true;

    EXPECT_TRUE(caps.supports_container("mp4"));
    EXPECT_FALSE(caps.supports_container("mkv"));
    EXPECT_TRUE(caps.supports_container(""));
    EXPECT_TRUE(caps.supports_video_codec("av1"));
    EXPECT_FALSE(caps.supports_video_codec("vp9"));
    EXPECT_TRUE(caps.supports_audio_codec("aac"));
    EXPECT_TRUE(caps.supports_subtitle_format("vtt"));
    EXPECT_TRUE(caps.drm.any());
    EXPECT_TRUE(caps.features.pip);
}

TEST(CapabilitiesTest, EqualityIsValueBased) {
    lmz::Capabilities a;
    a.containers = {"mp4"};
    a.features.pip = true;
    auto b = a;
    EXPECT_EQ(a, b);
    b.features.pip = false;
    EXPECT_NE(a, b);
}

TEST(PlayerEventTest, EventTypeNameMatchesJsContract) {
    using namespace lmz::events;
    EXPECT_EQ(lmz::event_type_name(lmz::PlayerEvent{StateChanged{}}), "state_changed");
    EXPECT_EQ(lmz::event_type_name(lmz::PlayerEvent{Prepared{}}), "prepared");
    EXPECT_EQ(lmz::event_type_name(lmz::PlayerEvent{ProgressChanged{}}), "progress_changed");
    EXPECT_EQ(lmz::event_type_name(lmz::PlayerEvent{BufferingStart{}}), "buffering_start");
    EXPECT_EQ(lmz::event_type_name(lmz::PlayerEvent{BufferingEnd{}}), "buffering_end");
    EXPECT_EQ(lmz::event_type_name(lmz::PlayerEvent{Ended{}}), "ended");
    EXPECT_EQ(lmz::event_type_name(lmz::PlayerEvent{PictureInPictureChanged{true}}), "picture_in_picture_changed");
    EXPECT_EQ(lmz::event_type_name(lmz::PlayerEvent{SubtitleDelayChanged{42}}), "subtitle_delay_changed");
    EXPECT_EQ(lmz::event_type_name(lmz::PlayerEvent{AudioDelayChanged{-10}}), "audio_delay_changed");
    EXPECT_EQ(lmz::event_type_name(lmz::PlayerEvent{ErrorEvent{}}), "error");
}

TEST(PlayerEventTest, VariantPayloadEquality) {
    lmz::PlayerEvent e1 = lmz::events::ProgressChanged{1000, 60'000};
    lmz::PlayerEvent e2 = lmz::events::ProgressChanged{1000, 60'000};
    lmz::PlayerEvent e3 = lmz::events::ProgressChanged{2000, 60'000};
    EXPECT_EQ(e1, e2);
    EXPECT_NE(e1, e3);
}

TEST(PlayerEventTest, StateChangedCarriesPreviousAndNext) {
    lmz::events::StateChanged sc{lmz::PlayerState::kReady, lmz::PlayerState::kPlaying};
    EXPECT_EQ(sc.previous_state, lmz::PlayerState::kReady);
    EXPECT_EQ(sc.state, lmz::PlayerState::kPlaying);
}

}
