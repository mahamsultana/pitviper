#!/usr/bin/env bash
# Builds AnTT in the folder given. "Rattle: Set Up AnTT" runs it, and so can you.
# Run again after a failure, it goes on from what is there.
set -euo pipefail

folder=${1:?usage: setup-antt.sh FOLDER}
repository=${RATTLE_REPOSITORY:-https://github.com/anthropics/rattle}
commit=3237c1496bb7566637d2bacf51c67d8c984d4e56

say() { printf '\n== %s\n' "$*"; }

missing=()
for program in git curl; do
  command -v "$program" >/dev/null || missing+=("$program")
done
command -v cc >/dev/null || missing+=("a C compiler")
if [ ${#missing[@]} -gt 0 ]; then
  printf 'Missing: %s\n' "${missing[@]}"
  echo 'On Debian or Ubuntu: sudo apt install git curl build-essential'
  exit 1
fi

mkdir -p "$folder"
cd "$folder"

if ! command -v rustup >/dev/null; then
  export CARGO_HOME=$PWD/cargo RUSTUP_HOME=$PWD/rustup
  export PATH=$CARGO_HOME/bin:$PATH
  if [ ! -x "$CARGO_HOME/bin/rustup" ]; then
    say "Installing Rust in $folder"
    curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs -o rustup-init.sh
    sh rustup-init.sh -y --no-modify-path --profile minimal --default-toolchain none
    rm rustup-init.sh
  fi
fi

if [ "$(git -C rattle rev-parse -q --verify HEAD 2>/dev/null)" != "$commit" ]; then
  say "Downloading Rattle's repository, some 150 MB"
  [ -d rattle/.git ] || git init -q rattle
  git -C rattle fetch --depth 1 "$repository" "$commit"
  git -C rattle checkout -q --detach FETCH_HEAD
fi

say 'Building antt. This takes 15 to 30 minutes.'
cd rattle/antt
# With every core at work, the rest of the computer comes to a halt.
cores=$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 2)
jobs=${JOBS:-$((cores > 2 ? cores / 2 : 1))}
nice -n 15 cargo build --release --locked --jobs "$jobs" -p antt

say "Done: $PWD/target/release/antt"
