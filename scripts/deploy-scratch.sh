#!/usr/bin/env bash
# Builds the site and deploys it to a scratch Lambda Web Function, creating the
# function on first use. Prints the endpoint URL.
#
#   npm run deploy:scratch [-- <function-name>]
#
# ADMIN_SESSION_SECRET and ADMIN_EMAILS pass through to the function when set.
# Lambda stores them as plain revision configuration, so use only a throwaway
# secret here; production should read it from AWS Secrets Manager.
set -euo pipefail

name="${1:-cottongeeks-scratch}"
root="$(cd "$(dirname "$0")/.." && pwd)"
package="$root/deploy/build"

cd "$root"
npm run build

# The package: the browser assets, the server bundled with every dependency
# it imports (27 MB instead of 308 MB of production node_modules, for faster
# cold starts), sharp built for Lambda's Linux arm64, since its native binary
# can't be bundled, and an index.js that starts the server on Lambda's address.
rm -rf "$package"
mkdir -p "$package/dist"
cp -R dist/client "$package/dist/client"
npx rolldown dist/server/entry.mjs --dir "$package/dist/server" \
  --platform node --format esm --external sharp \
  --entry-file-names '[name].mjs' --chunk-file-names 'chunks/[name]-[hash].mjs'
cp deploy/lambda-entry.js "$package/index.js"
echo '{ "private": true, "type": "module" }' >"$package/package.json"
sharp_version="$(node -p "require('./node_modules/sharp/package.json').version")"
npm install --prefix "$package" "sharp@$sharp_version" --os=linux --cpu=arm64 --libc=glibc \
  --ignore-scripts --no-package-lock --no-audit --no-fund

env_args=(--env NODE_ENV=production)
for key in ADMIN_SESSION_SECRET ADMIN_EMAILS; do
  if [[ -n "${!key:-}" ]]; then env_args+=(--env "$key=${!key}"); fi
done

aws lambda-web deploy \
  --name "$name" \
  --code "$package" \
  --entry-point index.js \
  --runtime nodejs24.x \
  --revision-description "$(git rev-parse --short HEAD 2>/dev/null || echo local) $(date -u +%FT%TZ)" \
  --tags project=cottongeeks --tags purpose=scratch \
  --create \
  "${env_args[@]}"
