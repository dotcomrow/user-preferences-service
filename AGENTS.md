# Agent instructions — User Preferences Service

Follow the organization standards at https://github.com/dotcomrow/.github/blob/418e61629c637a2ffdd42daeff02eec6f9e1bcf5/AGENTS.md. Shared release tooling is maintained in dotcomrow/suncoast-development-automation.

## Local contract

- Inspect current branch, worktree and existing architecture before modifying code. Preserve unrelated changes and existing authentication, API behavior, and data durability.
- Validate with npm ci, npm run typecheck, npm test, and npm run build. For Kubernetes changes, also perform manifest validation and verify the actual Argo CD rollout in the intended environment.
- Keep the database external to the cluster. Follow existing idempotent bootstrap and migration conventions. Never edit an already-applied migration; use a new forward migration.
- Keep the existing Vault and External Secrets delivery model, target Secret keys and database tunnel behavior. Never commit or expose secret values.
- Keep the current GitOps deployment and GHCR latest plus sha-commit image tags. When semantic release tags are enabled, they supplement latest rather than replace it.
- Use conventional commit messages. Author structured, explicitly public or internal release metadata only for intentional releases. Treat this service as internal unless a public product mapping and release eligibility are explicitly established.
- Never publish a customer-facing release based on a successful image build, preview deployment, or a mutable latest tag alone. Verify the intended production artifact, actual rollout and readiness.
- Preserve synchronous preference CRUD behavior and existing service transport/integration contracts unless the requested change explicitly changes them.

## Release automation pilot

The release-pilot workflow validates use of the common version planning action without changing image builds, deployment, tags, GitHub releases, CMS content or production. The fixture is synthetic test data, not a release intent. Do not enable release publication until this pilot and the existing deployment verification path have been validated.
