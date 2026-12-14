# Robot codes — `AGENTS.md`

`Car/` holds the robot car implementation.

- Inherits the root `AGENTS.md`. Run `python3 scripts/aiva_lint.py --staged` from the repository root before committing. There are no module build or test commands yet.
- Actuator, motion, and control-loop changes require bounds checks, watchdog and emergency-stop invariants, and simulation evidence before merge.
- See [architecture](architecture.md) and [design](../Design/Robot%20codes/design.md).
