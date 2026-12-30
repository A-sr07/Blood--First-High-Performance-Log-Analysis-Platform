#!/bin/sh
# Installs the Blood compiler that LogForge is built with, for the current user.
#
#     tools/install_blood.sh              into ~/.blood
#     tools/install_blood.sh /opt/blood   into another folder
#
# The checksums below are those of the release that LogForge was tested with. Whatever is downloaded
# must match them, so a changed release or a changed installer stops here.
set -eu

VERSION=0.0.26
RELEASE=https://github.com/anomalyco/blood/releases/download/v$VERSION
INSTALLER=https://raw.githubusercontent.com/anomalyco/blood/v$VERSION/tools/install/install.sh
INSTALLER_SHA256=274a4dcb8b763c0f565110f77aa764f26b1d46dd071cbed569ecf195ede8adb3

root=${1:-$HOME/.blood}
case "$(uname -s)-$(uname -m)" in
    Linux-x86_64) archive=blood-$VERSION-linux-x86_64.tar.gz sha256=48d8559540831112ae35d5699db990eec5176566eee8e3ac29505fd34e62c1e6 ;;
    *) echo "LogForge was only tested on Linux with an x86-64 processor; see DEVELOPMENT.md" >&2; exit 1 ;;
esac

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
fetch() { curl --proto '=https' --tlsv1.2 -fsSL --retry 3 --connect-timeout 30 --max-time 600 -o "$2" "$1"; }
fetch "$INSTALLER" "$work/install.sh"
fetch "$RELEASE/$archive" "$work/$archive"
printf '%s  %s\n' "$INSTALLER_SHA256" install.sh "$sha256" "$archive" > "$work/expected"
(cd "$work" && sha256sum --check --strict expected)

printf '%s  %s\n' "$sha256" "$archive" > "$work/SHA256SUMS.txt"
sh "$work/install.sh" --version "$VERSION" --archive "$work/$archive" --checksums "$work/SHA256SUMS.txt" --root "$root"
"$root/bin/blood" --version
