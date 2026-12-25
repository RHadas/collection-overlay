# Repository protection settings

Apply these settings in GitHub repository Settings → Branches (or Rulesets). The connected GitHub integration can inspect branch protection but does not expose a write action for changing these repository-level settings.

Create rules for both `main` and `feature/multi-streamer-platform`:

- Require a pull request before merging.
- Require the `validate` GitHub Actions status check.
- Require branches to be up to date before merging.
- Require conversation resolution.
- Block force pushes and branch deletion.
- Do not require signed commits until the repository's commit workflow is configured to sign them.
- Keep administrator enforcement enabled.

The repository now includes `.github/CODEOWNERS`. If another maintainer is added later, enable required Code Owner review and assign that maintainer. A solo owner cannot approve their own pull request, so do not enable mandatory Code Owner approval while the owner is the only reviewer.

After saving, verify both branch rules show as active. Do not merge the multi-streamer platform until the required checks pass.
