# Repository protection settings

The repository ruleset **SC // Protected Branches** is active and targets both `main` and `feature/multi-streamer-platform`.

Verified configuration:
- Require a pull request before merging (0 required approvals; appropriate for a solo owner).
- Require the `validate` GitHub Actions status check.
- Require branches to be up to date before merging.
- Require conversation resolution.
- Block force pushes.
- No bypass actors; the connected owner cannot bypass the ruleset.
- Merge commits are the only allowed merge method.
- Signed commits, Code Owner approval, and automated code scanning/coverage requirements are not enabled.

**Remaining optional hardening:** enable the Ruleset's `Restrict deletions` rule for both protected branches. It was not enabled in the current ruleset, so branch deletion is not currently blocked by this ruleset.

The repository includes `.github/CODEOWNERS`. If another maintainer is added later, enable required Code Owner review and assign that maintainer. Do not require Code Owner approval while the owner is the only reviewer.

Do not merge the multi-streamer platform until the production blockers in `PRODUCTION_RELEASE_CHECKLIST.md` are resolved and the owner explicitly approves release.
