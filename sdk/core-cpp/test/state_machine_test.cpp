#include <gtest/gtest.h>

#include "lmz/error.h"
#include "lmz/state_machine.h"

namespace {

TEST(StateMachineTest, AllowsValidPlaybackTransitions) {
    lmz::StateMachine machine;
    EXPECT_EQ(machine.state(), lmz::PlayerState::kIdle);

    auto t = machine.transition_to(lmz::PlayerState::kPreparing);
    EXPECT_EQ(t.previous_state, lmz::PlayerState::kIdle);
    EXPECT_EQ(t.state, lmz::PlayerState::kPreparing);

    EXPECT_EQ(machine.transition_to(lmz::PlayerState::kReady).state, lmz::PlayerState::kReady);
    EXPECT_EQ(machine.transition_to(lmz::PlayerState::kPlaying).state, lmz::PlayerState::kPlaying);
    EXPECT_EQ(machine.transition_to(lmz::PlayerState::kPaused).state, lmz::PlayerState::kPaused);
    EXPECT_EQ(machine.transition_to(lmz::PlayerState::kReleased).state, lmz::PlayerState::kReleased);
}

TEST(StateMachineTest, RejectsInvalidTransitions) {
    lmz::StateMachine machine;
    EXPECT_THROW(machine.transition_to(lmz::PlayerState::kPlaying), lmz::LmzPlayerException);

    try {
        machine.transition_to(lmz::PlayerState::kPlaying);
        FAIL() << "expected exception";
    } catch (const lmz::LmzPlayerException& ex) {
        EXPECT_EQ(ex.code(), lmz::PlayerErrorCode::kInvalidState);
        EXPECT_NE(std::string{ex.what()}.find("Cannot transition"), std::string::npos);
    }
}

TEST(StateMachineTest, EndedCanReturnToReady) {
    lmz::StateMachine machine{lmz::PlayerState::kEnded};
    EXPECT_EQ(machine.transition_to(lmz::PlayerState::kReady).state, lmz::PlayerState::kReady);
}

TEST(StateMachineTest, IdempotentTransitionDoesNotChangeState) {
    lmz::StateMachine machine{lmz::PlayerState::kPlaying};
    auto t = machine.transition_to(lmz::PlayerState::kPlaying);
    EXPECT_EQ(t.previous_state, lmz::PlayerState::kPlaying);
    EXPECT_EQ(t.state, lmz::PlayerState::kPlaying);
    EXPECT_EQ(machine.state(), lmz::PlayerState::kPlaying);
}

TEST(StateMachineTest, CanTransitionToMatchesTable) {
    lmz::StateMachine machine{lmz::PlayerState::kReady};
    EXPECT_TRUE(machine.can_transition_to(lmz::PlayerState::kPlaying));
    EXPECT_TRUE(machine.can_transition_to(lmz::PlayerState::kSeeking));
    EXPECT_FALSE(machine.can_transition_to(lmz::PlayerState::kBuffering));
    EXPECT_FALSE(machine.can_transition_to(lmz::PlayerState::kEnded));
}

TEST(StateMachineTest, AssertNotReleasedThrowsAfterRelease) {
    lmz::StateMachine machine;
    machine.assert_not_released();
    machine.transition_to(lmz::PlayerState::kReleased);
    EXPECT_THROW(machine.assert_not_released(), lmz::LmzPlayerException);
}

TEST(StateMachineTest, ReleasedIsTerminal) {
    lmz::StateMachine machine;
    machine.transition_to(lmz::PlayerState::kReleased);
    EXPECT_THROW(machine.transition_to(lmz::PlayerState::kIdle), lmz::LmzPlayerException);
    EXPECT_THROW(machine.transition_to(lmz::PlayerState::kPlaying), lmz::LmzPlayerException);
}

TEST(StateMachineTest, FailedRecoversToIdleOnly) {
    lmz::StateMachine machine{lmz::PlayerState::kFailed};
    EXPECT_FALSE(machine.can_transition_to(lmz::PlayerState::kPlaying));
    EXPECT_TRUE(machine.can_transition_to(lmz::PlayerState::kIdle));
    EXPECT_TRUE(machine.can_transition_to(lmz::PlayerState::kReleased));

    EXPECT_EQ(machine.transition_to(lmz::PlayerState::kIdle).state, lmz::PlayerState::kIdle);
}

TEST(StateMachineTest, FullPlaybackArc) {
    lmz::StateMachine machine;
    machine.transition_to(lmz::PlayerState::kResolvingSource);
    machine.transition_to(lmz::PlayerState::kPreparing);
    machine.transition_to(lmz::PlayerState::kReady);
    machine.transition_to(lmz::PlayerState::kPlaying);
    machine.transition_to(lmz::PlayerState::kBuffering);
    machine.transition_to(lmz::PlayerState::kPlaying);
    machine.transition_to(lmz::PlayerState::kSeeking);
    machine.transition_to(lmz::PlayerState::kPlaying);
    machine.transition_to(lmz::PlayerState::kEnded);
    machine.transition_to(lmz::PlayerState::kReady);
    machine.transition_to(lmz::PlayerState::kReleased);
    EXPECT_EQ(machine.state(), lmz::PlayerState::kReleased);
}

}
