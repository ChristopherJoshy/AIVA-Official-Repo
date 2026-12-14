---
description: Create a compliant cross-folder access request entry in root Requests.md
agent: build
---
The user wants access to another AIVA folder: $ARGUMENTS

1. Identify the active GitHub user via `gh api user --jq .login`.
2. Do NOT read or modify any files inside the target folder.
3. Append a properly formatted block to root `Requests.md`:
   - `name of the folder to access:`
   - `reason:`
   - `your-github-user:`
   - `your folder:`
   - `APPROVED: false`
4. Commit the change on the user's `<folder>-<username>` branch and prepare a PR so the target folder's maintainer (or Super Admin `christopherjoshy`) can approve it by setting `APPROVED: true`.
