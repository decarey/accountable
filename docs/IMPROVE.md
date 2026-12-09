# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change. Read, in this order:
   - the review's findings, Important and nits;
   - what the person corrected or overruled in the conversation;
   - what the checks and hooks caught, including the Stop hook's failures;
   - the "What changed during the build" section of the change's `plan.md`.
2. Check each mistake against **Seen once**, below.
   - **The second time:** add the correction to AGENTS.md or `docs/review.md`, or suggest a change to `docs/STANDARDS.md` for the person to make. If a tool can catch it, add it to the checks instead. Prove that the new check fails on a planted example, then remove the example. Then take the entry off Seen once.
   - **The first time:** add it to Seen once, with the change's name.
3. Remove anything out of date: spec wording the change made untrue, plan promises it didn't keep, file names and paths that moved, and Seen once entries more than five changes old.
4. Improve this file, so that the next round makes a better change. Keep this as the last step.

## Seen once

Each entry: what went wrong, and on which change.

- The session's working folder was left inside `frontend/src`, so the Stop hook ran `npm run check:quick` in the frontend package and failed. Run commands from the repo root, or use absolute paths. (`dark-mode`)
- A test-only dev server was left running on another port, and Vite refused to start the Playwright server beside it. Stop extra servers before running the end-to-end tests. (`dark-mode`)
- `cp` is aliased to `cp -i` in this shell, so a file restore waited for an answer and silently did nothing. Use `/bin/cp -f` in scripts. (`dark-mode`)
- The Stop hook failed between writing new spec IDs and building them, as `AGENTS.md`'s order (spec, then plan, then code) makes it do. Say so to the person rather than adding placeholder tests or manual entries. (`dark-mode`)
- The plan claimed something from a search that was too narrow: no hard-coded colours, but `'#fff'` has three digits. Back a "there are none" claim with a test, not a one-off search. (`dark-mode`)
- 18 unit tests checked class names, so a rename broke them although nothing a person would see had changed. (`dark-mode`)
