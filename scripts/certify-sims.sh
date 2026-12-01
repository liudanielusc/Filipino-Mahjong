#!/usr/bin/env bash
# Release-candidate simulations on the current code (QA certification). Runs in parallel:
#   AI:        AI_GAMES (default 1000) full matches per preset, mixed Easy/Medium/Hard
#   bots:      BOT_GAMES (default 10000) full matches per preset
#   crosscheck: XC_GAMES (default 3000) bot matches per preset, every offered win played out
# Results: qa-artifacts/sim-*.json and sim-*.log. Expect 20-40 minutes on 8 cores.
set -u
cd "$(dirname "$0")/.."
mkdir -p qa-artifacts
run() { env $1 npx vitest run tests/sim/large.test.ts > "qa-artifacts/$2.log" 2>&1; echo "$2 exit=$?"; }
for v in pinoyStandard classicNoJoker visayan; do
  run "LARGE_SIM=ai SIM_VARIANT=$v SIM_GAMES=${AI_GAMES:-1000}" "sim-ai-$v" &
  run "LARGE_SIM=bots SIM_VARIANT=$v SIM_GAMES=${BOT_GAMES:-10000}" "sim-bots-$v" &
done
wait
for v in pinoyStandard classicNoJoker visayan; do
  run "SIM_CROSSCHECK=1 LARGE_SIM=bots SIM_VARIANT=$v SIM_GAMES=${XC_GAMES:-3000}" "sim-bots-$v-crosscheck" &
done
wait
echo done
