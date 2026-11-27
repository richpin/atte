#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

exec mise run validate:rust
