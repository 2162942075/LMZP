#pragma once

#include <string_view>

namespace lmz {

inline constexpr std::string_view kCoreVersion = "0.0.1";

[[nodiscard]] std::string_view core_version() noexcept;

}
