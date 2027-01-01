set -eu
D=$1
cp audit.ts "$D/src/qa-adv.ts"
"$D/node_modules/.bin/esbuild" "$D/src/qa-adv.ts" --bundle --platform=node --outfile="$D/qa-adv.cjs"
node "$D/qa-adv.cjs"
