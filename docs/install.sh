#!/bin/sh
# Installs the Quell Feed server without Docker, on Linux and macOS:
#   curl -sSL https://quellfeed.de/install.sh | sh
#
# It is TrailBase (https://trailbase.io), downloaded from its own releases, plus our module and
# the web app. Nothing needs root, everything is in two places:
#   ~/.local/bin/quell-feed-server     the command
#   ~/.local/share/quell-feed/         app/ is replaced by an update, data/ is yours
#
# Run it again to update.
set -eu

BUNDLE=${QUELL_BUNDLE:-https://github.com/wi-wissen/quell-feed/releases/latest/download/quell-feed-server.tar.gz}
HOME_DIR=$HOME/.local/share/quell-feed
COMMAND=$HOME/.local/bin/quell-feed-server

die() { echo "quell: $1" >&2; exit 1; }
for tool in curl tar unzip; do
  command -v "$tool" >/dev/null || die "please install $tool first"
done

case $(uname -s) in
  Linux) system=linux ;;
  Darwin) system=apple_darwin ;;
  *) die "this works on Linux and macOS, use Docker here: https://quellfeed.de/server" ;;
esac
case $(uname -m) in
  x86_64 | amd64) processor=x86_64 ;;
  aarch64 | arm64) processor=aarch64 ;;
  *) die "there is no TrailBase for this processor ($(uname -m))" ;;
esac

mkdir -p "$HOME_DIR" "$(dirname "$COMMAND")"
new=$(mktemp -d "$HOME_DIR/new.XXXXXX")
trap 'rm -rf "$new"' EXIT

echo "Downloading Quell Feed"
curl -fsSL --retry 3 -o "$new/bundle.tar.gz" "$BUNDLE" || die "could not download $BUNDLE"
tar -xzf "$new/bundle.tar.gz" -C "$new"

# The bundle names the version of TrailBase that our module was built for.
version=$(cat "$new/app/trailbase-version")
echo "Downloading TrailBase $version"
zip=trailbase_v${version}_${processor}_$system.zip
curl -fsSL --retry 3 -o "$new/trailbase.zip" \
  "https://github.com/trailbaseio/trailbase/releases/download/v$version/$zip" || die "could not download $zip"
unzip -q -o "$new/trailbase.zip" trail -d "$new/app"
chmod +x "$new/app/trail" "$new/app/entrypoint.sh"

rm -rf "$HOME_DIR/app"
mv "$new/app" "$HOME_DIR/app"
cat > "$COMMAND" <<EOF
#!/bin/sh
export APP_DIR="$HOME_DIR/app" TRAIL="$HOME_DIR/app/trail" DEPOT="\${DEPOT:-$HOME_DIR/data}"
exec "$HOME_DIR/app/entrypoint.sh"
EOF
chmod +x "$COMMAND"

echo
echo "Done. Start the server with"
echo "  $COMMAND"
echo "The first start prints the password for admin@localhost. Then open http://localhost:4000"
