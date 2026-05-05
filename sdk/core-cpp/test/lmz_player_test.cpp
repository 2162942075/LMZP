#include <gtest/gtest.h>

#include <memory>
#include <string>
#include <utility>
#include <variant>
#include <vector>

#include "lmz/error.h"
#include "lmz/fake_engine.h"
#include "lmz/lmz_player.h"
#include "lmz/player_event.h"
#include "lmz/player_state.h"
#include "lmz/source.h"

namespace {

using lmz::FakeEngine;
using lmz::FakeEngineOptions;
using lmz::LmzPlayerException;
using lmz::LMZPlayer;
using lmz::MediaError;
using lmz::PlayerErrorCode;
using lmz::PlayerEvent;
using lmz::PlayerState;
using lmz::RemoteUrlSource;
using lmz::Source;
using lmz::Subscription;

Source make_remote_source() {
    RemoteUrlSource s;
    s.url = "https://example.test/video.mp4";
    return Source{s};
}

std::vector<std::string> collect_event_types(const std::vector<PlayerEvent>& events) {
    std::vector<std::string> types;
    types.reserve(events.size());
    for (const auto& e : events) {
        types.emplace_back(lmz::event_type_name(e));
    }
    return types;
}

// Engine that throws a configurable error from prepare(). Used for fallback tests.
class FailingPrepareEngine final : public lmz::EngineAdapter {
public:
    FailingPrepareEngine(std::string name, MediaError error)
        : name_(std::move(name)), error_(std::move(error)) {}

    [[nodiscard]] std::string_view name() const noexcept override { return name_; }
    [[nodiscard]] const lmz::Capabilities& capabilities() const noexcept override { return caps_; }

    void prepare(const lmz::EngineSource&) override { throw LmzPlayerException(error_); }
    void play() override {}
    void pause() override {}
    void stop() override {}
    void seek(std::int64_t) override {}
    void set_rate(double) override {}
    void set_volume(double) override {}
    void set_muted(bool) override {}
    void set_video_fit_mode(lmz::VideoFitMode) override {}
    void set_subtitle_delay(std::int64_t) override {}
    void set_audio_delay(std::int64_t) override {}
    void select_track(std::string_view) override {}
    void release() override {}
    [[nodiscard]] Subscription on_event(lmz::EngineEventListener) override { return Subscription{}; }

private:
    std::string name_;
    MediaError error_;
    lmz::Capabilities caps_{};
};

TEST(LMZPlayerTest, ConstructorRejectsEmptyEngineList) {
    EXPECT_THROW(LMZPlayer{std::vector<std::shared_ptr<lmz::EngineAdapter>>{}}, LmzPlayerException);
}

TEST(LMZPlayerTest, ConstructorRejectsNullEngine) {
    EXPECT_THROW(LMZPlayer{std::shared_ptr<lmz::EngineAdapter>{}}, LmzPlayerException);
}

TEST(LMZPlayerTest, InitialStateIsIdle) {
    LMZPlayer player(std::make_shared<FakeEngine>(FakeEngineOptions{120'000}));
    EXPECT_EQ(player.state(), PlayerState::kIdle);
    EXPECT_EQ(player.position_ms(), 0);
    EXPECT_EQ(player.duration_ms(), 0);
    EXPECT_FALSE(player.source().has_value());
    EXPECT_FALSE(player.resolved_source().has_value());
    EXPECT_FALSE(player.last_error().has_value());
    EXPECT_EQ(player.engine_name(), std::string_view{"fake"});
}

TEST(LMZPlayerTest, SetSourceEmitsSourceSetAndPopulatesContentId) {
    LMZPlayer player(std::make_shared<FakeEngine>(FakeEngineOptions{60'000}));
    std::vector<PlayerEvent> events;
    auto sub = player.on_event([&events](const PlayerEvent& e) { events.push_back(e); });

    player.set_source(make_remote_source());

    ASSERT_TRUE(player.source().has_value());
    ASSERT_TRUE(player.content_id().has_value());
    EXPECT_FALSE(player.content_id()->empty());
    ASSERT_EQ(events.size(), 1u);
    const auto* set = std::get_if<lmz::events::SourceSet>(&events.front());
    ASSERT_NE(set, nullptr);
    EXPECT_EQ(set->source_type, "remote_url");
}

TEST(LMZPlayerTest, PrepareWithoutSourceThrowsInvalidState) {
    LMZPlayer player(std::make_shared<FakeEngine>(FakeEngineOptions{60'000}));
    try {
        player.prepare();
        FAIL() << "expected LmzPlayerException";
    } catch (const LmzPlayerException& ex) {
        EXPECT_EQ(ex.code(), PlayerErrorCode::kInvalidState);
    }
}

TEST(LMZPlayerTest, PrepareResolvesAndReachesReady) {
    LMZPlayer player(std::make_shared<FakeEngine>(FakeEngineOptions{120'000}));
    player.set_source(make_remote_source());

    std::vector<PlayerEvent> events;
    auto sub = player.on_event([&events](const PlayerEvent& e) { events.push_back(e); });

    player.prepare();

    EXPECT_EQ(player.state(), PlayerState::kReady);
    EXPECT_EQ(player.duration_ms(), 120'000);
    ASSERT_TRUE(player.resolved_source().has_value());
    EXPECT_EQ(player.resolved_source()->source_type, "remote_url");

    EXPECT_EQ(collect_event_types(events),
              (std::vector<std::string>{
                  "state_changed",        // -> kResolvingSource
                  "source_resolved",
                  "state_changed",        // -> kPreparing
                  "prepared",
                  "tracks_changed",
                  "state_changed"         // -> kReady
              }));
}

TEST(LMZPlayerTest, PlayAndPauseTransitionStates) {
    LMZPlayer player(std::make_shared<FakeEngine>(FakeEngineOptions{60'000}));
    player.set_source(make_remote_source());
    player.prepare();

    std::vector<PlayerEvent> events;
    auto sub = player.on_event([&events](const PlayerEvent& e) { events.push_back(e); });

    player.play();
    EXPECT_EQ(player.state(), PlayerState::kPlaying);

    player.pause();
    EXPECT_EQ(player.state(), PlayerState::kPaused);

    EXPECT_EQ(collect_event_types(events),
              (std::vector<std::string>{"first_frame_rendered", "state_changed", "state_changed"}));
}

TEST(LMZPlayerTest, SeekRoundTripsBackToPlaying) {
    LMZPlayer player(std::make_shared<FakeEngine>(FakeEngineOptions{60'000}));
    player.set_source(make_remote_source());
    player.prepare();
    player.play();

    std::vector<PlayerEvent> events;
    auto sub = player.on_event([&events](const PlayerEvent& e) { events.push_back(e); });

    player.seek(15'000);

    EXPECT_EQ(player.state(), PlayerState::kPlaying);
    EXPECT_EQ(player.position_ms(), 15'000);
    EXPECT_EQ(collect_event_types(events),
              (std::vector<std::string>{"state_changed", "seek_completed", "progress_changed", "state_changed"}));
}

TEST(LMZPlayerTest, StopReturnsToReadyFromPlaying) {
    LMZPlayer player(std::make_shared<FakeEngine>(FakeEngineOptions{60'000}));
    player.set_source(make_remote_source());
    player.prepare();
    player.play();

    player.stop();
    EXPECT_EQ(player.state(), PlayerState::kReady);
    EXPECT_EQ(player.position_ms(), 0);
}

TEST(LMZPlayerTest, PlayBeforePrepareThrowsInvalidState) {
    LMZPlayer player(std::make_shared<FakeEngine>(FakeEngineOptions{}));
    try {
        player.play();
        FAIL() << "expected LmzPlayerException";
    } catch (const LmzPlayerException& ex) {
        EXPECT_EQ(ex.code(), PlayerErrorCode::kInvalidState);
    }
}

TEST(LMZPlayerTest, EngineErrorEventTransitionsToFailed) {
    auto engine = std::make_shared<FakeEngine>(FakeEngineOptions{60'000});
    LMZPlayer player(engine);
    player.set_source(make_remote_source());
    player.prepare();

    std::vector<PlayerEvent> events;
    auto sub = player.on_event([&events](const PlayerEvent& e) { events.push_back(e); });

    engine->emit(lmz::PlayerEvent{lmz::events::ErrorEvent{
        MediaError{PlayerErrorCode::kDecoderInitFailed, "boom"}}});

    EXPECT_EQ(player.state(), PlayerState::kFailed);
    ASSERT_TRUE(player.last_error().has_value());
    EXPECT_EQ(player.last_error()->code, PlayerErrorCode::kDecoderInitFailed);
    EXPECT_EQ(player.last_error()->message, "boom");
    EXPECT_EQ(collect_event_types(events),
              (std::vector<std::string>{"state_changed", "error"}));
}

TEST(LMZPlayerTest, ReleaseStopsFurtherCallsAndClearsListeners) {
    LMZPlayer player(std::make_shared<FakeEngine>(FakeEngineOptions{60'000}));
    player.set_source(make_remote_source());
    player.prepare();

    int hits = 0;
    auto sub = player.on_event([&hits](const PlayerEvent&) { ++hits; });

    player.release();
    EXPECT_EQ(player.state(), PlayerState::kReleased);

    EXPECT_THROW(player.set_source(make_remote_source()), LmzPlayerException);
    EXPECT_THROW(player.prepare(), LmzPlayerException);
    EXPECT_THROW(player.play(), LmzPlayerException);
    EXPECT_THROW(player.pause(), LmzPlayerException);
    EXPECT_THROW(player.seek(0), LmzPlayerException);

    player.release();
    EXPECT_EQ(hits, 1);
}

TEST(LMZPlayerTest, UnsubscribeStopsReceivingEvents) {
    LMZPlayer player(std::make_shared<FakeEngine>(FakeEngineOptions{60'000}));
    int hits = 0;
    auto sub = player.on_event([&hits](const PlayerEvent&) { ++hits; });

    player.set_source(make_remote_source());
    player.prepare();
    const int after_prepare = hits;
    sub.unsubscribe();
    player.play();
    EXPECT_EQ(hits, after_prepare);
}

TEST(LMZPlayerTest, PrepareFallsBackToNextEngineWhenPrimaryReportsFallbackAvailable) {
    MediaError fallback_err{PlayerErrorCode::kCodecUnsupported, "primary unsupported"};
    fallback_err.fallback_available = true;
    auto failing = std::make_shared<FailingPrepareEngine>("failing", fallback_err);
    auto fake = std::make_shared<FakeEngine>(FakeEngineOptions{60'000});
    LMZPlayer player(std::vector<std::shared_ptr<lmz::EngineAdapter>>{failing, fake});

    std::vector<PlayerEvent> events;
    auto sub = player.on_event([&events](const PlayerEvent& e) { events.push_back(e); });

    player.set_source(make_remote_source());
    player.prepare();

    EXPECT_EQ(player.state(), PlayerState::kReady);
    EXPECT_EQ(player.engine_name(), std::string_view{"fake"});

    bool saw_fallback = false;
    for (const auto& e : events) {
        if (const auto* f = std::get_if<lmz::events::EngineFallback>(&e)) {
            EXPECT_EQ(f->from_engine, "failing");
            EXPECT_EQ(f->error.code, PlayerErrorCode::kCodecUnsupported);
            saw_fallback = true;
        }
    }
    EXPECT_TRUE(saw_fallback);
}

TEST(LMZPlayerTest, PrepareFailsWhenNoEngineCanPrepareAndLastErrorPropagates) {
    MediaError err1{PlayerErrorCode::kCodecUnsupported, "first failed"};
    err1.fallback_available = true;
    MediaError err2{PlayerErrorCode::kDecoderInitFailed, "second failed"};
    auto a = std::make_shared<FailingPrepareEngine>("a", err1);
    auto b = std::make_shared<FailingPrepareEngine>("b", err2);
    LMZPlayer player(std::vector<std::shared_ptr<lmz::EngineAdapter>>{a, b});
    player.set_source(make_remote_source());

    try {
        player.prepare();
        FAIL() << "expected LmzPlayerException";
    } catch (const LmzPlayerException& ex) {
        EXPECT_EQ(ex.code(), PlayerErrorCode::kDecoderInitFailed);
    }
    EXPECT_EQ(player.state(), PlayerState::kFailed);
    ASSERT_TRUE(player.last_error().has_value());
    EXPECT_EQ(player.last_error()->code, PlayerErrorCode::kDecoderInitFailed);
}

TEST(LMZPlayerTest, SetSourceFromPreparedStateResetsToIdle) {
    LMZPlayer player(std::make_shared<FakeEngine>(FakeEngineOptions{60'000}));
    player.set_source(make_remote_source());
    player.prepare();
    EXPECT_EQ(player.state(), PlayerState::kReady);

    player.set_source(make_remote_source());
    EXPECT_EQ(player.state(), PlayerState::kIdle);
}

}
