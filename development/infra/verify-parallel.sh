#!/bin/sh
# Independent lanes, bounded browser concurrency on the 16 GB Mac mini.
set -eu
cd "$(dirname "$0")/.."
mkdir -p .data
OUT=$(mktemp -d "$PWD/.data/parallel-check.XXXXXX")
npm test > "$OUT/api.log" 2>&1 & api=$!
( set -e; npm run test:browser; npm run test:browser:features; npm run test:browser:composer ) > "$OUT/messages.log" 2>&1 & messages=$!
( set -e; npm run test:browser:layout; npm run test:browser:resize; npm run test:browser:workflow; npm run test:browser:navigation-v018; npm run test:browser:chat-list-sync; node tests/browser-directory.mjs; node tests/browser-profile-v021.mjs; node tests/browser-read-receipts-v021.mjs ) > "$OUT/layout.log" 2>&1 & layout=$!
( set -e; npm run test:browser:rooms; npm run test:browser:edit; npm run test:browser:ui; npm run test:browser:social; npm run test:browser:actions; npm run test:browser:workspace; npm run test:browser:management; npm run test:browser:increment; npm run test:browser:translation; npm run test:browser:parity; npm run test:browser:file-hover; npm run test:browser:workspace-sync; npm run test:browser:activity; npm run test:browser:ui-v017 ) > "$OUT/interaction.log" 2>&1 & interaction=$!
(
 set -e
 node tests/browser-thread-links-v022.mjs
 node tests/browser-partial-quote-v022.mjs
 node tests/browser-group-history-v022.mjs
 node tests/browser-starred-contacts.mjs
 node tests/browser-chat-window-v022.mjs
) > "$OUT/verified-increment.log" 2>&1 & verified=$!
rc=0
for pid in "$api" "$messages" "$layout" "$interaction" "$verified"; do wait "$pid" || rc=1; done
for log in "$OUT"/*.log; do printf '\n--- %s ---\n' "$log"; tail -24 "$log"; done
printf '\nEvidence: %s\n' "$OUT"
exit "$rc"
