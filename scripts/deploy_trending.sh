#!/usr/bin/env bash
# Bootstrap only the Trending publisher. Keep unrelated local changes and commits private.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
remote='git@github.com:renyuzhuo/GitHub-Top.git'
files=(.github/workflows/update-trending.yml scripts/update_trending.py tests/test_trending.py)
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
git clone --depth=1 --single-branch --branch develop "$remote" "$tmp/repo"
cd "$tmp/repo"
for file in "${files[@]}"; do
  if [[ -e "$file" ]] && ! cmp -s "$root/$file" "$file"; then
    echo "Remote file exists and differs, review before updating: $file" >&2
    exit 1
  fi
  mkdir -p "$(dirname "$file")"
  cp "$root/$file" "$file"
done
git add -- "${files[@]}"
if git diff --cached --quiet; then
  echo 'Trending workflow already installed.'
else
  git diff --cached --check
  git commit -m "Publish GitHub Trending daily rankings to a dedicated Issue"
  git push origin HEAD:refs/heads/develop
fi
echo 'https://github.com/renyuzhuo/GitHub-Top/actions/workflows/update-trending.yml'
