#pragma once

#include <cstdint>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "lmz/engine_adapter.h"
#include "lmz/engine_selector.h"
#include "lmz/error.h"
#include "lmz/event_emitter.h"
#include "lmz/player_event.h"
#include "lmz/player_state.h"
#include "lmz/source.h"
#include "lmz/source_resolver.h"
#include "lmz/state_machine.h"
#include "lmz/subscription.h"

namespace lmz {

class LMZPlayer {
public:
    explicit LMZPlayer(std::shared_ptr<EngineAdapter> engine);
    explicit LMZPlayer(std::vector<std::shared_ptr<EngineAdapter>> engines,
                       std::shared_ptr<SourceResolver> resolver = nullptr,
                       std::shared_ptr<EngineSelector> selector = nullptr);
    ~LMZPlayer();

    LMZPlayer(const LMZPlayer&) = delete;
    LMZPlayer& operator=(const LMZPlayer&) = delete;
    LMZPlayer(LMZPlayer&&) = delete;
    LMZPlayer& operator=(LMZPlayer&&) = delete;

    void set_source(Source source, ResolveOptions options = {});
    void prepare();
    void play();
    void pause();
    void stop();
    void seek(std::int64_t position_ms);
    void release();

    [[nodiscard]] Subscription on_event(EngineEventListener listener);

    [[nodiscard]] PlayerState state() const noexcept { return state_machine_.state(); }
    [[nodiscard]] std::int64_t position_ms() const noexcept { return position_ms_; }
    [[nodiscard]] std::int64_t duration_ms() const noexcept { return duration_ms_; }
    [[nodiscard]] const std::optional<Source>& source() const noexcept { return source_; }
    [[nodiscard]] const std::optional<ResolvedSource>& resolved_source() const noexcept { return resolved_source_; }
    [[nodiscard]] const std::optional<std::string>& content_id() const noexcept { return content_id_; }
    [[nodiscard]] const std::optional<MediaError>& last_error() const noexcept { return last_error_; }
    [[nodiscard]] std::string_view engine_name() const noexcept;

private:
    void initialize_resolver_and_selector(std::shared_ptr<SourceResolver> resolver,
                                          std::shared_ptr<EngineSelector> selector);
    void bind_engine();
    void set_engine(std::shared_ptr<EngineAdapter> engine);
    void handle_engine_event(const PlayerEvent& event);
    void transition(PlayerState next);
    void transition_if_allowed(PlayerState next);
    void fail(MediaError error);
    void assert_prepared(std::string_view command) const;
    void emit_engine_fallback(const EngineAdapter& engine, const MediaError& error);
    static bool is_prepared_state(PlayerState state) noexcept;
    static bool is_fallback_eligible(const MediaError& error) noexcept;

    std::vector<std::shared_ptr<EngineAdapter>> engines_;
    std::shared_ptr<SourceResolver> resolver_;
    std::shared_ptr<EngineSelector> selector_;
    std::shared_ptr<EngineAdapter> engine_;
    StateMachine state_machine_;
    EventEmitter<PlayerEvent> events_;
    Subscription engine_subscription_;
    std::optional<Source> source_;
    std::optional<ResolvedSource> resolved_source_;
    std::optional<std::string> content_id_;
    bool content_id_explicit_ = false;
    std::int64_t position_ms_ = 0;
    std::int64_t duration_ms_ = 0;
    std::optional<MediaError> last_error_;
};

}
