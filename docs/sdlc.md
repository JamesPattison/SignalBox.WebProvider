# Secure development life cycle

How changes to `@pattisoft/signalbox-web-provider` are planned, made, tested, reviewed and released. This document is evidence for ISO 27001 Annex A control 8.25; its git history is part of that evidence. It follows the process in `signalbox-api`'s `docs/sdlc.md` and is honest about what is not yet in place (see the last section).

## Branching

- `master` is the default branch. Nothing is committed to it directly except the squash-merge that finishes an issue.
- Work happens on short-lived branches: `feature/<NNNN>-<short-name>` for a Story, `bugfix/<NNNN>-<short-name>` for a Bug.
- Branches are made in place in the one working copy (no git worktrees). See AGENTS.md › Local working copy.

## Work tracking

Every change starts from an issue: a Story (estimated 1, 2, 3, 5 or 8 points, with Given/When/Then acceptance criteria) or a Bug (who found it, unestimated). Until a GitHub remote exists, issues are files in [`docs/issues/`](issues/README.md), numbered from `0001` in this repository. A change that needs an API change has its `[API]` Story in `signalbox-api`, and the API change merges first.

## Change flow

Until GitHub exists, a "pull request" is a local squash-merge. After an issue's last commit:

1. `npm run check` passes: `tsc --noEmit`, `eslint . --max-warnings 0`, `vitest run` and `npm audit --omit=dev --audit-level=moderate`. `npm run build` succeeds.
2. The self-review checklist from [`.github/pull_request_template.md`](../.github/pull_request_template.md) is copied into the issue file under `## Self-review`, each item ticked, with a note of how the change was tested.
3. `git checkout master && git merge --squash feature/<NNNN>-<name> && git commit`, titled `#<NNNN> | <plain sentence> (Web)`, then the branch is deleted.
4. The issue's `Status:` is set to `Done`, and `CHANGELOG.md` gets a line under `[Unreleased]`.

Commit messages follow Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`).

## Testing

| Tier | Where | What it covers |
| --- | --- | --- |
| Unit | `test/` (Vitest) | Resolution, the HTTP round trip, the cache, polling and the provider lifecycle, with `fetch`, storage, timers and `document` faked |
| SDK | `test/integration/` (Vitest) | The provider driven through the real `@openfeature/web-sdk` |
| Contract | `test/contract/` (Vitest) | A response captured from the real API still parses and resolves |
| End to end | `signalbox-samples` (Playwright) | The demo script, once the samples exist |

TypeScript runs in strict mode and ESLint runs `strictTypeChecked` with zero warnings allowed, so code-quality findings fail the gate.

## Release

Releases are semantic-version git tags (`v0.1.0`) with a `CHANGELOG.md` entry and the current `THIRD_PARTY_NOTICES`. `.github/workflows/publish.yml` publishes a tagged version to GitHub Packages once a remote exists; until then nothing is published and the samples use `npm link`.

## AI-assisted code

Code written with AI assistants (Claude Code and others) goes through exactly the same gates as any other code: an issue, a branch, the full test suite, the self-review checklist and the squash-merge. The assistant follows AGENTS.md. Commits it helped write carry a `Co-Authored-By` trailer naming the model, so its contribution is visible in history.

## Dependencies

Only MIT, BSD or Apache-2.0 packages, recorded in `THIRD_PARTY_NOTICES` in the same change; ISC (MIT-equivalent) is accepted for development tools that never ship. Versions are pinned exactly in `package.json` and locked in `package-lock.json`. The package has no runtime dependencies besides its `@openfeature/web-sdk` peer. Banned packages are listed in AGENTS.md.

## Threat model

[threat-model.md](threat-model.md) lists the assets, trust boundaries, threats with the test that proves each mitigation, and the gaps still open. It is reviewed at the end of every stage, and in any change that adds a request, a stored value or a new browser API.

## Controls not yet in place

The project is local-only with one developer. These controls from the design brief are not yet active. Each has a local substitute and a trigger that turns it on.

| Control | ISO 27001 (2022) | Local substitute today | Turns on when |
| --- | --- | --- | --- |
| Remote hosting with named MFA accounts and quarterly access review | 8.4 | Code lives on one developer's machine; no one else has access | Remote created |
| Protected branches (no direct push, no force push, linear history) | 8.32 | Every change is a squash-merge from a feature branch, following the change flow above | Remote created (private repos need a paid GitHub plan for branch protection) |
| Required CI checks on every pull request | 8.29 | `npm run check` is run locally before every merge; `.github/workflows/ci.yml` is ready | Remote created |
| CodeQL code scanning | 8.29 | TypeScript strict mode and ESLint `strictTypeChecked` with zero warnings | Remote created (GitHub Code Security add-on for private repos) |
| Secret scanning with push protection | 8.28 | No secrets in this repository; `.gitignore` excludes `.env`; self-review checklist item | Remote created (GitHub Secret Protection add-on for private repos) |
| Dependabot alerts and updates | 8.8 | `npm audit --omit=dev` on every merge; `.github/dependabot.yml` is ready | Remote created |
| Independent review and approval | 8.32 | Mandatory self-review checklist recorded in each issue file | Second developer joins |
| Signed commits | 8.32 | Unsigned; authorship is the single local developer | Signing key set up |
| CODEOWNERS | 8.32 | Not needed with one developer | Second developer joins |
