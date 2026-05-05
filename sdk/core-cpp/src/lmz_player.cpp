#include "lmz/lmz_player.h"

#include <stdexcept>
#include <string>
#include <utility>
#include <variant>

#include "lmz/capability_registry.h"

namespace lmz {

LMZPlayer::LMZPlayer(std::shared_ptr<EngineAdapter> engine)
    : LMZPlayer(std::vector<std::shared_ptr<EngineAdapter>>{std::move(engine)}) {}

LMZPlayer::LMZPlayer(std::vector<std::shared_ptr<EngineAdapter>> engines,
                     std::shared_ptr<SourceResolver> resolver,
                     std::shared_ptr<EngineSelector> selector)
    : engines_(std::move(engines)) {
    if (engines_.empty()) {
        throw LmzPlayerException(MediaError{
            PlayerErrorCode::kInvalidState,
            "LMZPlayer requires at least one engine"
        });
    }
    for (const auto& engine : engines_) {
        if (!engine) {
            throw LmzPlayerException(MediaError{
                PlayerErrorCode::kInvalidState,
                "LMZPlayer requires non-null engines"
            });
        }
    }
    initialize_resolver_and_selector(std::move(resolver), std::move(selector));
    set_engine(engines_.front());
}

LMZPlayer::~LMZPlayer() {
    if (engine_subscription_.active()) {
        engine_subscription_.unsubscribe();
    }
}

void LMZPlayer::initialize_resolver_and_selector(std::shared_ptr<SourceResolver> resolver,
                                                 std::shared_ptr<EngineSelector> selector) {
    resolver_ = resolver ? std::move(resolver) : std::make_shared<SourceResolver>();
    selector_ = selector ? std::move(selector) : std::make_shared<EngineSelector>(engines_);
}

void LMZPlayer::set_source(Source source, ResolveOptions options) {
    state_machine_.assert_not_released();

    if (is_prepared_state(state_machine_.state())) {
        try {
            engine_->stop();
        } catch (...) {
            // engine.stop() failures during source switch are non-fatal
        }
        transition(PlayerState::kIdle);
    } else if (state_machine_.state() == PlayerState::kFailed) {
        transition(PlayerState::kIdle);
    }

    source_ = std::move(source);
    content_id_explicit_ = options.content_id.has_value();
    content_id_ = options.content_id.has_value()
        ? *options.content_id
        : create_content_id(*source_);
    resolved_source_ = std::nullopt;
    last_error_ = std::nullopt;
    position_ms_ = 0;
    duration_ms_ = 0;

    events_.emit(PlayerEvent{events::SourceSet{
        std::string{source_type_name(*source_)},
        content_id_
    }});
}

void LMZPlayer::prepare() {
    state_machine_.assert_not_released();
    if (!source_) {
        throw LmzPlayerException(MediaError{
            PlayerErrorCode::kInvalidState,
            "Source must be set before prepare"
        });
    }

    transition(PlayerState::kResolvingSource);

    std::vector<std::shared_ptr<EngineAdapter>> candidates;
    try {
        ResolveOptions resolve_options;
        if (content_id_explicit_ && content_id_) {
            resolve_options.content_id = *content_id_;
        }
        resolved_source_ = resolver_->resolve(*source_, resolve_options);
        content_id_ = resolved_source_->content_id;
        events_.emit(PlayerEvent{events::SourceResolved{
            resolved_source_->source_type,
            content_id_
        }});
        transition(PlayerState::kPreparing);
        candidates = selector_->select_all(*resolved_source_);
    } catch (const LmzPlayerException& ex) {
        fail(ex.error());
        throw;
    } catch (const std::exception& ex) {
        fail(MediaError{PlayerErrorCode::kUnknown, ex.what()});
        throw;
    }

    if (candidates.empty()) {
        MediaError err{PlayerErrorCode::kCodecUnsupported,
                       "No engine compatible with the resolved source"};
        fail(err);
        throw LmzPlayerException(std::move(err));
    }

    std::optional<MediaError> last_error;
    for (std::size_t i = 0; i < candidates.size(); ++i) {
        const bool is_last = (i + 1 == candidates.size());
        auto& engine = candidates[i];

        if (state_machine_.state() == PlayerState::kFailed) {
            transition(PlayerState::kIdle);
            transition(PlayerState::kPreparing);
        }

        set_engine(engine);
        last_error_ = std::nullopt;

        try {
            engine->prepare(resolved_source_->engine_source);
        } catch (const LmzPlayerException& ex) {
            last_error = ex.error();
            if (!is_last && is_fallback_eligible(ex.error())) {
                emit_engine_fallback(*engine, ex.error());
                continue;
            }
            fail(ex.error());
            throw;
        } catch (const std::exception& ex) {
            MediaError err{PlayerErrorCode::kUnknown, ex.what()};
            last_error = err;
            if (!is_last) {
                emit_engine_fallback(*engine, err);
                continue;
            }
            fail(err);
            throw LmzPlayerException(std::move(err));
        }

        if (state_machine_.state() == PlayerState::kFailed) {
            MediaError failure_error = last_error_.value_or(MediaError{
                PlayerErrorCode::kUnknown,
                "Engine prepare failed"
            });
            last_error = failure_error;
            if (!is_last && is_fallback_eligible(failure_error)) {
                emit_engine_fallback(*engine, failure_error);
                continue;
            }
            throw LmzPlayerException(std::move(failure_error));
        }

        transition(PlayerState::kReady);
        return;
    }

    MediaError final_error = last_error.value_or(MediaError{
        PlayerErrorCode::kUnknown,
        "No engine could prepare source"
    });
    if (state_machine_.state() != PlayerState::kFailed) {
        fail(final_error);
    }
    throw LmzPlayerException(std::move(final_error));
}

void LMZPlayer::play() {
    state_machine_.assert_not_released();
    if (state_machine_.state() == PlayerState::kFailed) {
        throw LmzPlayerException(last_error_.value_or(MediaError{
            PlayerErrorCode::kInvalidState,
            "Cannot play from failed state"
        }));
    }
    assert_prepared("play");

    engine_->play();
    transition(PlayerState::kPlaying);
}

void LMZPlayer::pause() {
    state_machine_.assert_not_released();
    assert_prepared("pause");
    engine_->pause();
    transition(PlayerState::kPaused);
}

void LMZPlayer::stop() {
    state_machine_.assert_not_released();
    assert_prepared("stop");
    engine_->stop();
    position_ms_ = 0;
    transition(PlayerState::kReady);
}

void LMZPlayer::seek(std::int64_t position_ms) {
    state_machine_.assert_not_released();
    assert_prepared("seek");
    const auto resume_state = state_machine_.state() == PlayerState::kPlaying
        ? PlayerState::kPlaying
        : PlayerState::kPaused;
    transition(PlayerState::kSeeking);
    engine_->seek(position_ms);
    position_ms_ = position_ms;
    transition(resume_state);
}

void LMZPlayer::release() {
    if (state_machine_.state() == PlayerState::kReleased) return;

    if (engine_subscription_.active()) {
        engine_subscription_.unsubscribe();
    }
    try {
        engine_->release();
    } catch (...) {
        // engine release errors are non-fatal during teardown
    }
    transition(PlayerState::kReleased);
    events_.clear();
}

Subscription LMZPlayer::on_event(EngineEventListener listener) {
    return events_.subscribe(std::move(listener));
}

std::string_view LMZPlayer::engine_name() const noexcept {
    return engine_ ? engine_->name() : std::string_view{};
}

void LMZPlayer::bind_engine() {
    if (engine_subscription_.active()) {
        engine_subscription_.unsubscribe();
    }
    engine_subscription_ = engine_->on_event(
        [this](const PlayerEvent& event) { handle_engine_event(event); });
}

void LMZPlayer::set_engine(std::shared_ptr<EngineAdapter> engine) {
    if (engine == engine_) return;
    if (engine_subscription_.active()) {
        engine_subscription_.unsubscribe();
    }
    engine_ = std::move(engine);
    bind_engine();
}

void LMZPlayer::emit_engine_fallback(const EngineAdapter& engine, const MediaError& error) {
    events_.emit(PlayerEvent{events::EngineFallback{
        std::string{engine.name()},
        error
    }});
}

bool LMZPlayer::is_fallback_eligible(const MediaError& error) noexcept {
    return error.fallback_available;
}

void LMZPlayer::handle_engine_event(const PlayerEvent& event) {
    if (const auto* prepared = std::get_if<events::Prepared>(&event)) {
        if (prepared->duration_ms) duration_ms_ = *prepared->duration_ms;
    } else if (const auto* progress = std::get_if<events::ProgressChanged>(&event)) {
        position_ms_ = progress->position_ms;
        if (progress->duration_ms) duration_ms_ = *progress->duration_ms;
    } else if (const auto* buffered = std::get_if<events::BufferedChanged>(&event)) {
        if (buffered->duration_ms) duration_ms_ = *buffered->duration_ms;
    } else if (std::holds_alternative<events::BufferingStart>(event)) {
        transition_if_allowed(PlayerState::kBuffering);
    } else if (std::holds_alternative<events::BufferingEnd>(event)) {
        transition_if_allowed(PlayerState::kPlaying);
    } else if (const auto* ended = std::get_if<events::Ended>(&event)) {
        if (ended->position_ms) position_ms_ = *ended->position_ms;
        if (ended->duration_ms) duration_ms_ = *ended->duration_ms;
        transition_if_allowed(PlayerState::kEnded);
    } else if (const auto* err = std::get_if<events::ErrorEvent>(&event)) {
        fail(err->error);
        return;
    }

    events_.emit(event);
}

void LMZPlayer::transition(PlayerState next) {
    try {
        const auto t = state_machine_.transition_to(next);
        if (t.previous_state != t.state) {
            events_.emit(PlayerEvent{events::StateChanged{t.previous_state, t.state}});
        }
    } catch (const LmzPlayerException& ex) {
        last_error_ = ex.error();
        events_.emit(PlayerEvent{events::ErrorEvent{ex.error()}});
        throw;
    }
}

void LMZPlayer::transition_if_allowed(PlayerState next) {
    if (!state_machine_.can_transition_to(next)) return;
    const auto t = state_machine_.transition_to(next);
    if (t.previous_state != t.state) {
        events_.emit(PlayerEvent{events::StateChanged{t.previous_state, t.state}});
    }
}

void LMZPlayer::fail(MediaError error) {
    last_error_ = error;
    if (state_machine_.can_transition_to(PlayerState::kFailed)) {
        const auto t = state_machine_.transition_to(PlayerState::kFailed);
        events_.emit(PlayerEvent{events::StateChanged{t.previous_state, t.state}});
    }
    events_.emit(PlayerEvent{events::ErrorEvent{std::move(error)}});
}

void LMZPlayer::assert_prepared(std::string_view command) const {
    if (!is_prepared_state(state_machine_.state())) {
        std::string msg{command};
        msg.append(" requires a prepared source; current state is ");
        msg.append(to_string(state_machine_.state()));
        throw LmzPlayerException(MediaError{PlayerErrorCode::kInvalidState, std::move(msg)});
    }
}

bool LMZPlayer::is_prepared_state(PlayerState state) noexcept {
    switch (state) {
        case PlayerState::kReady:
        case PlayerState::kPlaying:
        case PlayerState::kPaused:
        case PlayerState::kBuffering:
        case PlayerState::kSeeking:
        case PlayerState::kEnded:
            return true;
        default:
            return false;
    }
}

}
