#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 the Botticelli authors
# SPDX-License-Identifier: AGPL-3.0-only

# Builds whisper.cpp's command-line program, whisper-cli, for Botticelli's
# installers: one self-contained executable that runs on any CPU of its
# platform (GGML_NATIVE=OFF), without OpenMP or a C++ runtime to install.
#
#   scripts/build-whisper.sh <whisper.cpp checkout> <x64|arm64>
#
# The last line printed is the path of the program.
set -euo pipefail

src="$1"
arch="$2"
build="$src/build-botticelli"
args=(
  -DCMAKE_BUILD_TYPE=Release
  -DBUILD_SHARED_LIBS=OFF
  -DGGML_NATIVE=OFF
  -DGGML_OPENMP=OFF
  -DWHISPER_BUILD_TESTS=OFF
  -DWHISPER_BUILD_SERVER=OFF
)
case "$(uname -s)" in
  Darwin)
    # whisper.cpp's own builds for Apple platforms need macOS 13.3
    args+=(-DCMAKE_OSX_DEPLOYMENT_TARGET=13.3)
    if [ "$arch" = arm64 ]; then
      args+=(-DCMAKE_OSX_ARCHITECTURES=arm64 -DGGML_METAL=ON -DGGML_METAL_EMBED_LIBRARY=ON)
    else
      # Intel Macs transcribe on the CPU, with Accelerate
      args+=(-DCMAKE_OSX_ARCHITECTURES=x86_64 -DGGML_METAL=OFF)
    fi
    ;;
  Linux)
    args+=("-DCMAKE_EXE_LINKER_FLAGS=-static-libgcc -static-libstdc++")
    ;;
  MINGW* | MSYS* | CYGWIN*)
    # the static C runtime: no Visual C++ redistributable needed
    args+=(-DCMAKE_POLICY_DEFAULT_CMP0091=NEW -DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded)
    ;;
esac

cmake -S "$src" -B "$build" "${args[@]}"
cmake --build "$build" --config Release --target whisper-cli --parallel 4

for program in "$build/bin/whisper-cli" "$build/bin/Release/whisper-cli.exe" "$build/bin/whisper-cli.exe"; do
  if [ -f "$program" ]; then
    echo "$program"
    exit 0
  fi
done
echo "build-whisper: whisper-cli was not built" >&2
exit 1
