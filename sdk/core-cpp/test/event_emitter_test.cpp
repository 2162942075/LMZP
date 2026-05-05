#include <gtest/gtest.h>

#include <string>
#include <vector>

#include "lmz/event_emitter.h"
#include "lmz/subscription.h"

namespace {

using lmz::Subscription;

TEST(EventEmitterTest, DefaultIsEmpty) {
    lmz::EventEmitter<int> emitter;
    EXPECT_EQ(emitter.listener_count(), 0u);
}

TEST(EventEmitterTest, SubscribeReceivesEmittedEvents) {
    lmz::EventEmitter<int> emitter;
    std::vector<int> received;
    auto sub = emitter.subscribe([&received](const int& value) { received.push_back(value); });

    emitter.emit(1);
    emitter.emit(2);
    emitter.emit(3);

    EXPECT_EQ(received, (std::vector<int>{1, 2, 3}));
}

TEST(EventEmitterTest, MultipleListenersAllReceive) {
    lmz::EventEmitter<std::string> emitter;
    std::vector<std::string> a;
    std::vector<std::string> b;
    auto sub_a = emitter.subscribe([&a](const std::string& s) { a.push_back(s); });
    auto sub_b = emitter.subscribe([&b](const std::string& s) { b.push_back(s); });

    EXPECT_EQ(emitter.listener_count(), 2u);
    emitter.emit("hello");

    EXPECT_EQ(a, std::vector<std::string>{"hello"});
    EXPECT_EQ(b, std::vector<std::string>{"hello"});
}

TEST(EventEmitterTest, UnsubscribeStopsFurtherEvents) {
    lmz::EventEmitter<int> emitter;
    int count = 0;
    auto sub = emitter.subscribe([&count](const int&) { ++count; });

    emitter.emit(0);
    EXPECT_EQ(count, 1);
    sub.unsubscribe();
    emitter.emit(0);
    emitter.emit(0);
    EXPECT_EQ(count, 1);
    EXPECT_EQ(emitter.listener_count(), 0u);
}

TEST(EventEmitterTest, ClearRemovesAllListeners) {
    lmz::EventEmitter<int> emitter;
    int hits = 0;
    auto a = emitter.subscribe([&hits](const int&) { ++hits; });
    auto b = emitter.subscribe([&hits](const int&) { ++hits; });

    emitter.clear();
    EXPECT_EQ(emitter.listener_count(), 0u);
    emitter.emit(7);
    EXPECT_EQ(hits, 0);
}

TEST(EventEmitterTest, ListenerCanUnsubscribeDuringDispatch) {
    lmz::EventEmitter<int> emitter;
    int hits = 0;
    Subscription* self = nullptr;
    auto sub = emitter.subscribe([&hits, &self](const int&) {
        ++hits;
        if (self) self->unsubscribe();
    });
    self = &sub;

    emitter.emit(0);
    emitter.emit(0);
    EXPECT_EQ(hits, 1);
}

TEST(EventEmitterTest, NewListenerSubscribedDuringDispatchIsNotCalledForCurrentEvent) {
    lmz::EventEmitter<int> emitter;
    int late_hits = 0;
    Subscription late_sub;
    auto sub = emitter.subscribe([&](const int&) {
        if (!late_sub.active()) {
            late_sub = emitter.subscribe([&late_hits](const int&) { ++late_hits; });
        }
    });

    emitter.emit(0);
    EXPECT_EQ(late_hits, 0);
    emitter.emit(0);
    EXPECT_EQ(late_hits, 1);
}

}
