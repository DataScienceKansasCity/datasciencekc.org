#!/usr/bin/env bash
# Build script for Netlify deploy previews (invoked from netlify.toml).
#
# Production hosting stays on GitHub Pages; this script exists only so
# Netlify can build deploy previews of pull requests. It mirrors the
# recipe in .github/workflows/hugo.yaml: pinned Hugo extended + Dart Sass,
# because Netlify's build image ships neither (Blowfish needs Sass for its
# styles and Hugo extended for image processing).
#
# Environment variables Netlify provides during a build:
#   CONTEXT           production | deploy-preview | branch-deploy | dev
#   DEPLOY_PRIME_URL  primary URL for this deploy (used for canonical links)

set -euo pipefail

# Pinned tool versions come from the repo's single source of truth, which
# the GitHub workflows consume too (see renovate.json5).
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=versions.env
. "${repo_root}/versions.env"

# --- Install pinned Hugo extended + Dart Sass into a temp dir ---------
work_dir="$(mktemp -d)"
trap 'rm -rf "$work_dir"' EXIT

curl -fsSL \
  "https://github.com/gohugoio/hugo/releases/download/v${HUGO_VERSION}/hugo_extended_${HUGO_VERSION}_linux-amd64.tar.gz" \
  | tar -xz -C "$work_dir"

curl -fsSL \
  "https://github.com/sass/dart-sass/releases/download/${DART_SASS_VERSION}/dart-sass-${DART_SASS_VERSION}-linux-x64.tar.gz" \
  | tar -xz -C "$work_dir"

export PATH="${work_dir}:${work_dir}/dart-sass:${PATH}"

# --- Build ------------------------------------------------------------
# Each deploy gets canonical/share URLs for its own host.
hugo --minify --gc --baseURL "${DEPLOY_PRIME_URL:-https://datasciencekc.org}"

# --- Keep deploy previews out of search indexes ------------------------
if [ "${CONTEXT:-}" = "deploy-preview" ]; then
  printf 'User-agent: *\nDisallow: /\n' > public/robots.txt
fi
