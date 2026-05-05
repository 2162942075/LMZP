#pragma once

#include "lmz/player_state.h"

namespace lmz {

struct StateTransition {
    PlayerState previous_state;
    PlayerState state;
};

class StateMachine {
public:
    explicit StateMachine(PlayerState initial_state = PlayerState::kIdle) noexcept
        : state_(initial_state) {}

    [[nodiscard]] PlayerState state() const noexcept { return state_; }

    [[nodiscard]] bool can_transition_to(PlayerState next) const noexcept {
        return can_transition(state_, next);
    }

    StateTransition transition_to(PlayerState next);

    void assert_not_released() const;

private:
    PlayerState state_;
};

}
