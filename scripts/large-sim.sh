#!/usr/bin/env bash
# Run the QA Phase 3 simulations: 1,000 AI games and 10,000 bot games per variant, three at a time.
# Results: qa-artifacts/sim-<mode>-<variant>.json and qa-artifacts/sim-*.log
set -u
cd "$(dirname "$0")/.."
mkdir -p qa-artifacts
run() { LARGE_SIM=$1 SIM_VARIANT=$2 SIM_GAMES=$3 npx vitest run tests/sim/large.test.ts > "qa-artifacts/sim-$1-$2.log" 2>&1; echo "$1 $2 exit=$?"; }
for v in pinoyStandard classicNoJoker visayan; do run ai "$v" "${AI_GAMES:-1000}" & done
wait
for v in pinoyStandard classicNoJoker visayan; do run bots "$v" "${BOT_GAMES:-10000}" & done
wait
echo done
