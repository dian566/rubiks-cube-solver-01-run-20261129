[![Bounty](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![Rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/dian566/rubiks-cube-solver-01-run-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![Reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/dian566/rubiks-cube-solver-01-run-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

# Twelve-View Two-Phase Rubik's Cube Solver

Entry for [Build the best Rubik's Cube solver, 29 November 2026](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129) — $175 prize pool, 50 paid places.

`main.ts` solves all 10 cubes of a set in one run (Node 22, no install, deterministic, node-budgeted — never clock-budgeted). It runs Herbert Kociemba's two-phase algorithm (`twophase.mjs`, the kit's house baseline two-phase 1.0.0, derived from cubejs 1.3.2, MIT — see `NOTICE`) from **twelve views** of each cube — the six whole-cube orientations (one per face on top) and the inverse cube of each — and keeps the shortest solution any view finds. The inverse views search a different part of the two-phase tree and find the 16–18 move answers the plain orientations miss.

## Practice set score

| | Score |
|---|---|
| House baseline (two-phase 1.0.0, one view) | 564,967 |
| This entry (twelve views, 3M nodes/view) | **715,552** |

Practice solutions: 16, 19, 18, 20, 17, 19, 20, 19, 20, 17 moves against pars of 14, 15, 14, 14, 16, 14, 14, 15, 16, 15. Runtime ~18 s for the whole set on one CPU (limit 60 s).

## Run it

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Reads `/input/<id>/cube.txt`, writes `/output/<id>/solution.txt` for every instance. Two runs on the same set write byte-identical outputs.

## Layout

- `main.ts` — the entry: rotations, inverse views, node budgets, self-checking driver
- `twophase.mjs`, `cube.mjs` — the two-phase engine (kit baseline, MIT, see `NOTICE`)
- `LICENSE`, `NOTICE` — MIT licence and upstream attribution
