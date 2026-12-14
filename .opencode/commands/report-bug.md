---
description: File a GitHub issue via gh for a bug found in another module (never edit their code)
agent: build
---
Report a bug found in another AIVA module without editing any files outside your authorized folder: $ARGUMENTS

1. Verify you have NOT modified any files in the target module (`git status`).
2. Use `gh issue create` with a clear title (`<Module>: <concise bug summary>`) and body containing: reproduction steps, expected vs. actual behavior, relevant file/line references, and suggested invariant/property test.
