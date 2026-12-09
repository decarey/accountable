# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. For each one, ask why nothing caught it sooner, and make sure it's in a "Fixes from" section of `docs/STATUS.md`.
2. Compare them with the earlier "Fixes from" sections and "Still to do", and look for the same kind of mistake, even in a different place. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead, then undo the fix for a moment to see the check fail.
3. Remove anything out of date.
4. Improve this file, so that the next round makes a better change. Keep this as the last step.
