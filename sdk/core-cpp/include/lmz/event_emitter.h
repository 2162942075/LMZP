#pragma once

#include <cstddef>
#include <cstdint>
#include <functional>
#include <unordered_map>
#include <utility>
#include <vector>

#include "lmz/subscription.h"

namespace lmz {

template <typename Event>
class EventEmitter {
public:
    using Listener = std::function<void(const Event&)>;

    EventEmitter() = default;

    EventEmitter(const EventEmitter&) = delete;
    EventEmitter& operator=(const EventEmitter&) = delete;

    [[nodiscard]] Subscription subscribe(Listener listener) {
        const auto id = next_id_++;
        listeners_.emplace(id, std::move(listener));
        return Subscription([this, id]() { listeners_.erase(id); });
    }

    void emit(const Event& event) {
        std::vector<Listener> snapshot;
        snapshot.reserve(listeners_.size());
        for (const auto& [id, listener] : listeners_) {
            snapshot.push_back(listener);
        }
        for (const auto& listener : snapshot) {
            listener(event);
        }
    }

    void clear() noexcept {
        listeners_.clear();
    }

    [[nodiscard]] std::size_t listener_count() const noexcept {
        return listeners_.size();
    }

private:
    std::uint64_t next_id_ = 0;
    std::unordered_map<std::uint64_t, Listener> listeners_;
};

}
