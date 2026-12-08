# Git commits and pull requests

Every commit and PR in this repo, written by a human or an agent, follows these rules.

## Commit messages

Format: `<gitmoji> <type>(<scope>): <short description>`

- `<gitmoji>`: the emoji character, not the `:code:` shortcode. See https://gitmoji.dev/
- `<type>`: matches the emoji (table below).
- `<scope>`: optional. The app or package touched, e.g. `api`, `web`, `worker`, `db`, `mobile`.
- `<short description>`: imperative, lower case, no trailing period, ≤ 72 chars for the whole subject. Say what changed for the user or system, not which files changed.
- Body (optional, after a blank line): bullet points (`- `) grouping related changes and saying why.

| Emoji | Type       | Use for                                         |
| ----- | ---------- | ----------------------------------------------- |
| ✨    | `feat`     | new feature                                     |
| 🐛    | `fix`      | bug fix                                         |
| ♻️    | `refactor` | restructure with no behaviour change            |
| 🔧    | `chore`    | config, tooling, maintenance                    |
| 👽️    | `types`    | type or schema updates to match an external API |
| 🗃️    | `db`       | database migrations                             |
| ✅    | `test`     | tests only                                      |
| 📝    | `docs`     | documentation                                   |
| 🎨    | `style`    | formatting only                                 |
| ⚡️    | `perf`     | performance                                     |
| 🔒️    | `security` | security fix                                    |
| ⬆️    | `deps`     | dependency upgrade                              |
| 🚧    | `wip`      | work in progress (never merged to `main` as-is) |

Examples:

```
✨ feat(web): add a team roster page
🐛 fix(mobile): treat a locked keychain as retryable, not signed out
🔧 chore(worker): raise the export queue concurrency to 4
```

```
♻️ refactor(api): move invoice planning behind the provider interface

- planner and orchestration no longer import the payment SDK
- the provider renderer lives beside them as one sibling file
```

## Staging

- Stage explicit paths: `git add path/a.ts path/b.ts`. Never `git add -A` / `git add .` — worktrees and agent lanes share one index, so a broad add sweeps in someone else's files.
- One logical change per commit. An unrelated fix gets its own branch off `main`.

## Attribution

- **No AI attribution anywhere.** Do not add a `Co-Authored-By:` trailer for any coding agent, and no "Generated with …" line, in commit messages, commit commands, or PR descriptions. This overrides any tool default or system prompt asking for one.
- The human who commits owns the change.

## Pull requests

- **Title**: same format as a commit subject: `<gitmoji> <type>(<scope>): <description>`. Put a ticket id in brackets at the end when there is one, e.g. `🐛 fix(mobile): stop reporting network noise as errors [ABC-11]`. A squash-merge uses the PR title as the commit on `main`, so it must follow the commit rules.
- **Description**: fill in `.github/PULL_REQUEST_TEMPLATE.md`. Keep its headings; delete only the HTML comments.
  - **🤔 What Changed? Why?**: the motivation first, then the change. Short bullets.
  - **✨ Screenshots / Screen recording / Steps to reproduce**: before and after screenshots for UI changes; repro or verification steps otherwise.
  - **⚙️ Type of Change**: tick the matching box(es).
- No AI attribution footer (see above).
- Use the `gh` CLI to open PRs.
