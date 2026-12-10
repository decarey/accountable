# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches the spec and plan.md:** the change does what the spec (the summary in `docs/spec.md` and the area files in `docs/specs/` for every area the change touches) and the current change's `docs/changes/<branch name>/plan.md` say, with nothing missing and nothing extra.
- **Described by the spec:** flag any code whose behaviour neither `docs/spec.md` nor an area file in `docs/specs/` describes. Either the spec needs the behaviour added, or the code shouldn't be there.
- **Spec kept up to date:** every area file whose behaviour the change affects is updated in the same change, the index in `docs/spec.md` still lists every area file and the IDs each holds, and a new area has its own file in the index. Flag an area file that still describes the old behaviour.
- **Meets STANDARDS.md:** the change follows `docs/STANDARDS.md`, and does nothing it says won't be accepted.

## What the checks can't see

axe, which runs in the Playwright tests, skips some text. It ignores disabled controls and placeholder text. `QB4` still covers them ("every text"), so the reviewer checks their contrast by hand, in light and dark mode. On the `dark-mode` change, both slipped past every check: a disabled current-stage button, and placeholders in every field.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.