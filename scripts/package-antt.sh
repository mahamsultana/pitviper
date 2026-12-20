#!/usr/bin/env bash
# Packs a built antt with its library and every license that has to go with it.
# .github/workflows/antt.yml runs it on GitHub, after resources/setup-antt.sh.
set -euo pipefail

usage='usage: package-antt.sh RATTLE_CHECKOUT OUTPUT_FOLDER [ANTT_EXECUTABLE]'
rattle=$(realpath "${1:?$usage}")
mkdir -p "${2:?$usage}"
output=$(realpath "$2")
antt=$(realpath "${3:-$rattle/antt/target/release/antt}")

commit=$(git -C "$rattle" rev-parse HEAD)
name=antt-${commit:0:7}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
root=$work/$name
mkdir -p "$root/bin" "$root/crates"

strip -o "$root/bin/antt" "$antt"
chmod 755 "$root/bin/antt"

# Some of the library's files are links into third_party, so the links are followed.
cp -rL "$rattle/antt/lib" "$root/lib"
cp "$rattle/antt/LICENSE" "$rattle/antt/NOTICE.md" "$root/"
(
  cd "$rattle/antt"
  find third_party -type f \( -iname 'LICENSE*' -o -iname 'COPYING*' -o -iname 'COPYRIGHT*' -o -iname 'NOTICE*' \) \
    -exec cp --parents -t "$root" {} +
)

# The crates that are linked into the executable, as Cargo.lock names them.
registry=${CARGO_HOME:-$HOME/.cargo}/registry/src
without=()
while read -r crate; do
  source=$(find "$registry" -mindepth 2 -maxdepth 2 -type d -name "$crate" -print -quit)
  [ -n "$source" ] || continue # For another system, so cargo did not download it.
  (
    cd "$(dirname "$source")"
    find "$crate" -type f \( -iname 'LICENSE*' -o -iname 'LICENCE*' -o -iname 'COPYING*' -o -iname 'COPYRIGHT*' -o -iname 'NOTICE*' -o -iname 'UNLICENSE*' \) \
      -exec cp --parents -t "$root/crates" {} +
  )
  [ -d "$root/crates/$crate" ] || without+=("$crate")
done < <(awk -F'"' '/^name = /{n=$2} /^version = /{v=$2} /^source = /{print n "-" v}' "$rattle/antt/Cargo.lock")
if [ -z "$(ls "$root/crates")" ]; then
  echo "No crate was found in $registry" >&2
  exit 1
fi
if [ ${#without[@]} -gt 0 ]; then
  echo "These crates have no license file: ${without[*]}" >&2
  exit 1
fi

cat > "$root/README.txt" <<END
AnTT, built from https://github.com/anthropics/rattle
at commit $commit.

Copyright 2026 Anthropic PBC, under the Apache License 2.0: see LICENSE and NOTICE.md.
The licenses of the works it builds on are in third_party and crates.

This is an unofficial build by the Pitviper project, https://github.com/mahamsultana/pitviper.
Anthropic did not make it, and does not support it. The source is unchanged. The executable was
stripped of its debugging symbols, and links in lib were replaced by the files they point to.
END

archive=$name-linux-x64.tar.gz
tar -C "$work" --sort=name --owner=0 --group=0 --numeric-owner --mtime=@0 -cf - "$name" | gzip -9n > "$output/$archive"
(cd "$output" && sha256sum "$archive" | tee "$archive.sha256")
