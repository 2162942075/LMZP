#include <gtest/gtest.h>

#include <string>

#include "lmz/version.h"

TEST(SmokeTest, VersionConstantMatchesAccessor) {
    EXPECT_EQ(lmz::core_version(), lmz::kCoreVersion);
}

TEST(SmokeTest, VersionStringIsNotEmpty) {
    EXPECT_FALSE(lmz::core_version().empty());
}

TEST(SmokeTest, VersionStringHasSemVerShape) {
    const std::string version{lmz::core_version()};
    const auto first_dot = version.find('.');
    const auto second_dot = version.find('.', first_dot + 1);
    ASSERT_NE(first_dot, std::string::npos);
    ASSERT_NE(second_dot, std::string::npos);
    EXPECT_GT(first_dot, 0u);
    EXPECT_GT(second_dot, first_dot + 1);
    EXPECT_LT(second_dot, version.size() - 1);
}
