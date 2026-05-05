#include "lmz/player_state.h"

#include <array>
#include <utility>

namespace lmz {

namespace {

struct StateName {
    PlayerState state;
    std::string_view name;
};

constexpr std::array<StateName, 11> kStateNames = {{
    {PlayerState::kIdle, "idle"},
    {PlayerState::kResolvingSource, "resolving_source"},
    {PlayerState::kPreparing, "preparing"},
    {PlayerState::kReady, "ready"},
    {PlayerState::kPlaying, "playing"},
    {PlayerState::kPaused, "paused"},
    {PlayerState::kBuffering, "buffering"},
    {PlayerState::kSeeking, "seeking"},
    {PlayerState::kEnded, "ended"},
    {PlayerState::kFailed, "failed"},
    {PlayerState::kReleased, "released"}
}};

struct Transition {
    PlayerState from;
    PlayerState to;
};

constexpr std::array<Transition, 50> kAllowedTransitions = {{
    {PlayerState::kIdle, PlayerState::kResolvingSource},
    {PlayerState::kIdle, PlayerState::kPreparing},
    {PlayerState::kIdle, PlayerState::kReleased},
    {PlayerState::kIdle, PlayerState::kFailed},

    {PlayerState::kResolvingSource, PlayerState::kPreparing},
    {PlayerState::kResolvingSource, PlayerState::kFailed},
    {PlayerState::kResolvingSource, PlayerState::kReleased},

    {PlayerState::kPreparing, PlayerState::kReady},
    {PlayerState::kPreparing, PlayerState::kFailed},
    {PlayerState::kPreparing, PlayerState::kReleased},

    {PlayerState::kReady, PlayerState::kIdle},
    {PlayerState::kReady, PlayerState::kPreparing},
    {PlayerState::kReady, PlayerState::kPlaying},
    {PlayerState::kReady, PlayerState::kPaused},
    {PlayerState::kReady, PlayerState::kSeeking},
    {PlayerState::kReady, PlayerState::kReleased},
    {PlayerState::kReady, PlayerState::kFailed},

    {PlayerState::kPlaying, PlayerState::kIdle},
    {PlayerState::kPlaying, PlayerState::kReady},
    {PlayerState::kPlaying, PlayerState::kPaused},
    {PlayerState::kPlaying, PlayerState::kBuffering},
    {PlayerState::kPlaying, PlayerState::kSeeking},
    {PlayerState::kPlaying, PlayerState::kEnded},
    {PlayerState::kPlaying, PlayerState::kReleased},
    {PlayerState::kPlaying, PlayerState::kFailed},

    {PlayerState::kPaused, PlayerState::kIdle},
    {PlayerState::kPaused, PlayerState::kReady},
    {PlayerState::kPaused, PlayerState::kPlaying},
    {PlayerState::kPaused, PlayerState::kSeeking},
    {PlayerState::kPaused, PlayerState::kReleased},
    {PlayerState::kPaused, PlayerState::kFailed},

    {PlayerState::kBuffering, PlayerState::kReady},
    {PlayerState::kBuffering, PlayerState::kPlaying},
    {PlayerState::kBuffering, PlayerState::kPaused},
    {PlayerState::kBuffering, PlayerState::kSeeking},
    {PlayerState::kBuffering, PlayerState::kReleased},
    {PlayerState::kBuffering, PlayerState::kFailed},

    {PlayerState::kSeeking, PlayerState::kPlaying},
    {PlayerState::kSeeking, PlayerState::kPaused},
    {PlayerState::kSeeking, PlayerState::kReady},
    {PlayerState::kSeeking, PlayerState::kReleased},
    {PlayerState::kSeeking, PlayerState::kFailed},

    {PlayerState::kEnded, PlayerState::kReady},
    {PlayerState::kEnded, PlayerState::kPlaying},
    {PlayerState::kEnded, PlayerState::kSeeking},
    {PlayerState::kEnded, PlayerState::kReleased},
    {PlayerState::kEnded, PlayerState::kFailed},

    {PlayerState::kFailed, PlayerState::kIdle},
    {PlayerState::kFailed, PlayerState::kReleased}
}};

}

std::string_view to_string(PlayerState state) noexcept {
    for (const auto& entry : kStateNames) {
        if (entry.state == state) {
            return entry.name;
        }
    }
    return "unknown";
}

std::optional<PlayerState> player_state_from_string(std::string_view name) noexcept {
    for (const auto& entry : kStateNames) {
        if (entry.name == name) {
            return entry.state;
        }
    }
    return std::nullopt;
}

bool can_transition(PlayerState from, PlayerState to) noexcept {
    if (from == to) {
        return true;
    }
    for (const auto& transition : kAllowedTransitions) {
        if (transition.from == from && transition.to == to) {
            return true;
        }
    }
    return false;
}

}
