cmake_minimum_required(VERSION 3.25)

project(lmz_core_cpp
    VERSION 0.0.1
    DESCRIPTION "LMZ Player SDK native core (C++)"
    LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
    set(CMAKE_BUILD_TYPE Debug CACHE STRING "Build type" FORCE)
endif()

option(LMZ_CORE_BUILD_TESTS "Build LMZ core unit tests" ON)

if(MSVC)
    add_compile_options(/W4 /permissive-)
else()
    add_compile_options(-Wall -Wextra -Wpedantic)
endif()

add_library(lmz_core STATIC
    src/version.cpp
    src/player_state.cpp
    src/error.cpp
    src/player_event.cpp
    src/state_machine.cpp
    src/fake_engine.cpp
    src/lmz_player.cpp
    src/source.cpp
    src/source_resolver.cpp
    src/capability_registry.cpp
    src/engine_selector.cpp)

target_include_directories(lmz_core
    PUBLIC
        $<BUILD_INTERFACE:${CMAKE_CURRENT_SOURCE_DIR}/include>)

set_target_properties(lmz_core PROPERTIES
    POSITION_INDEPENDENT_CODE ON)

if(LMZ_CORE_BUILD_TESTS)
    enable_testing()
    add_subdirectory(test)
endif()
