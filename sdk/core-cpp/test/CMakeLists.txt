find_package(GTest CONFIG REQUIRED)

add_executable(lmz_core_smoke_test
    smoke_test.cpp)

target_link_libraries(lmz_core_smoke_test
    PRIVATE
        lmz_core
        GTest::gtest
        GTest::gtest_main)

add_executable(lmz_core_data_types_test
    data_types_test.cpp)

target_link_libraries(lmz_core_data_types_test
    PRIVATE
        lmz_core
        GTest::gtest
        GTest::gtest_main)

add_executable(lmz_core_fake_engine_test
    fake_engine_test.cpp)

target_link_libraries(lmz_core_fake_engine_test
    PRIVATE
        lmz_core
        GTest::gtest
        GTest::gtest_main)

add_executable(lmz_core_state_machine_test
    state_machine_test.cpp)

target_link_libraries(lmz_core_state_machine_test
    PRIVATE
        lmz_core
        GTest::gtest
        GTest::gtest_main)

add_executable(lmz_core_event_emitter_test
    event_emitter_test.cpp)

target_link_libraries(lmz_core_event_emitter_test
    PRIVATE
        lmz_core
        GTest::gtest
        GTest::gtest_main)

add_executable(lmz_core_lmz_player_test
    lmz_player_test.cpp)

target_link_libraries(lmz_core_lmz_player_test
    PRIVATE
        lmz_core
        GTest::gtest
        GTest::gtest_main)

add_executable(lmz_core_source_resolver_test
    source_resolver_test.cpp)

target_link_libraries(lmz_core_source_resolver_test
    PRIVATE
        lmz_core
        GTest::gtest
        GTest::gtest_main)

add_executable(lmz_core_capability_registry_test
    capability_registry_test.cpp)

target_link_libraries(lmz_core_capability_registry_test
    PRIVATE
        lmz_core
        GTest::gtest
        GTest::gtest_main)

add_executable(lmz_core_engine_selector_test
    engine_selector_test.cpp)

target_link_libraries(lmz_core_engine_selector_test
    PRIVATE
        lmz_core
        GTest::gtest
        GTest::gtest_main)

include(GoogleTest)
gtest_discover_tests(lmz_core_smoke_test)
gtest_discover_tests(lmz_core_data_types_test)
gtest_discover_tests(lmz_core_fake_engine_test)
gtest_discover_tests(lmz_core_state_machine_test)
gtest_discover_tests(lmz_core_event_emitter_test)
gtest_discover_tests(lmz_core_lmz_player_test)
gtest_discover_tests(lmz_core_source_resolver_test)
gtest_discover_tests(lmz_core_capability_registry_test)
gtest_discover_tests(lmz_core_engine_selector_test)
