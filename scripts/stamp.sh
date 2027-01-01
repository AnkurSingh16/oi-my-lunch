#!/bin/sh
# Adds ?v=<version> to the game's own scripts, so browsers never mix files from two updates.
# Usage: stamp.sh <index.html> <version>
set -e
perl -pi -e 's#src="js/([a-z]+)\.js"#src="js/$1.js?v='"$2"'"#' "$1"
want=$(ls "$(dirname "$1")"/js/*.js | wc -l); got=$(grep -c "\.js?v=$2\"" "$1")
[ "$want" -eq "$got" ] || { echo "stamped $got scripts, expected $want"; exit 1; }
echo "stamped $got scripts with $2"
