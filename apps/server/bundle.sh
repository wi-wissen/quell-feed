#!/bin/sh
# Packs what is ours, for docs/install.sh: everything in the image except TrailBase itself.
#   apps/server/bundle.sh <image> <file.tar.gz>
set -eu
dir=$(mktemp -d)
container=$(docker create "$1")
trap 'docker rm "$container" >/dev/null; rm -rf "$dir"' EXIT
mkdir "$dir/app"
for part in wasm web migrations entrypoint.sh; do
  docker cp -q "$container:/app/$part" "$dir/app/$part"
done
sed -n 's|^FROM trailbase/trailbase:||p' "$(dirname "$0")/Dockerfile" > "$dir/app/trailbase-version"
[ -s "$dir/app/trailbase-version" ] || { echo "no TrailBase version in the Dockerfile" >&2; exit 1; }
tar -czf "$2" -C "$dir" app
