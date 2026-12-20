#!/usr/bin/env bash
# Unpacks an archive of package-antt.sh and checks the tutorial with it: first as the reader gets it,
# with its holes, and then with the answers from its end filled in.
set -euo pipefail

archive=$(realpath "${1:?usage: try-antt.sh ARCHIVE}")
here=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
tar -xzf "$archive" -C "$work"
antt=$(echo "$work"/antt-*/bin/antt)
export ANTT_CACHE_DIR=$work/cache

mkdir -p "$work/tutorial/src"
echo "{\"name\": \"tutorial\", \"mounts\": {\"std\": \"$(dirname "$antt")/../lib\"}}" > "$work/tutorial/antt-project.json"
lesson=$work/tutorial/src/Lib.antt
cp "$here/resources/tutorial/src/Lib.antt" "$lesson"
"$antt" check --allow-holes "$lesson"

# "-- 6. refl, and then ap suc (zero_plus n)" answers two holes.
answers=$(sed -n '/^-- Answers/,$p' "$lesson" | sed -n 's/^-- [0-9]*\. //p' | sed 's/, and then /\n/')
while IFS= read -r answer; do
  ANSWER=$answer awk '!done && / = \?$/ { sub(/\?$/, ""); print $0 ENVIRON["ANSWER"]; done = 1; next } { print }' "$lesson" > "$work/next"
  mv "$work/next" "$lesson"
done <<< "$answers"
"$antt" check "$lesson"
echo 'The tutorial checks, with its holes and with its answers.'
