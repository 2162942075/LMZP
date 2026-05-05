#pragma once

#include <array>
#include <optional>
#include <string_view>

namespace lmz {

enum class PlayerState {
    kIdle,
    kResolvingSource,
    kPreparing,
    kReady,
    kPlaying,
    kPaused,
    kBuffering,
    kSeeking,
    kEnded,
    kFailed,
    kReleased
};

inline constexpr std::array<PlayerState, 11> kAllPlayerStates = {
    PlayerState::kIdle,
    PlayerState::kResolvingSource,
    PlayerState::kPreparing,
    PlayerState::kReady,
    PlayerState::kPlaying,
    PlayerState::kPaused,
    PlayerState::kBuffering,
    PlayerState::kSeeking,
    PlayerState::kEnded,
    PlayerState::kFailed,
    PlayerState::kReleased
};

[[nodiscard]] std::string_view to_string(PlayerState state) noexcept;

[[nodiscard]] std::optional<PlayerState> player_state_from_string(std::string_view name) noexcept;

[[nodiscard]] bool can_transition(PlayerState from, PlayerState to) noexcept;

}
