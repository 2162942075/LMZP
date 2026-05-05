#include "lmz/state_machine.h"

#include <string>

#include "lmz/error.h"

namespace lmz {

StateTransition StateMachine::transition_to(PlayerState next) {
    if (state_ == next) {
        return StateTransition{state_, state_};
    }

    if (!can_transition(state_, next)) {
        std::string message = "Cannot transition from ";
        message.append(to_string(state_));
        message.append(" to ");
        message.append(to_string(next));
        throw LmzPlayerException(MediaError{
            PlayerErrorCode::kInvalidState,
            std::move(message)
        });
    }

    const auto previous = state_;
    state_ = next;
    return StateTransition{previous, next};
}

void StateMachine::assert_not_released() const {
    if (state_ == PlayerState::kReleased) {
        throw LmzPlayerException(MediaError{
            PlayerErrorCode::kInvalidState,
            "Player has been released"
        });
    }
}

}
