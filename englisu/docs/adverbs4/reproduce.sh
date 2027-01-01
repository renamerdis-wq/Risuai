#!/usr/bin/env bash
set -eu
base=$(cd "$1" && pwd)
d=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp -R "$base/src/." "$tmp/"
cd "$tmp"
cp "$d"/{cases.txt,audit.ts,rule.ts,report.cjs} .
run(){ "$base/node_modules/.bin/esbuild" audit.ts --bundle --platform=node --outfile=a.cjs --log-level=error;node a.cjs; }
unset DRAFT
run > before
sed '/^RULES\[.w.possibly.\] =/,/^};/d' core/wordContext.ts >no-rule
{ cat no-rule; echo; cat rule.ts; } >core/wordContext.ts
export DRAFT=1
run > after
node report.cjs
cmp entries.json "$d/entries.json"
cmp review.tsv "$d/review.tsv"
