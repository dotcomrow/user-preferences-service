# User Preferences Service

Authenticated HTTP API for durable Suncoast application preferences. Each user
owns one JSON object stored in a dedicated PostgreSQL 18 database on the shared
Oracle Cloud database host. Users are identified only by the stable
`suncoast_identity_id` token claim; the generated Keycloak `sub` is retained by
the authentication layer but is never used as a storage key.

## API

All `/v1` routes require `Authorization: Bearer <token>`.

| Method | Route | Behavior |
| --- | --- | --- |
| `GET` | `/v1/preferences` | Returns the complete preferences JSON object. |
| `POST` | `/v1/preferences` | Creates the object. Returns `409` if it already exists. |
| `PUT` | `/v1/preferences` | Atomically sets one path without replacing unrelated values. |
| `DELETE` | `/v1/preferences?path=/a/b` | Deletes one top-level or nested path. |
| `DELETE` | `/v1/preferences` | Deletes the complete entry. |

`PUT` accepts an RFC 6901 JSON Pointer and any JSON value:

```json
{
  "path": "/appearance/theme",
  "value": "dark"
}
```

The response is the complete updated preferences object. `ETag` and
`X-Preferences-Version` expose the monotonically increasing row version.

Path updates are one PostgreSQL statement using `jsonb_set_deep`. Concurrent
updates to different paths therefore serialize on the row and preserve both
changes. The database also forces row-level security using a transaction-local
identity setting, providing a second ownership boundary behind the API's
authenticated `WHERE user_id = ...` predicates.

## Local development

```sh
cp .env.example .env
npm install
npm run typecheck
npm test
npm run build
```

Start a local PostgreSQL tunnel or point `DATABASE_URL` at a disposable local
database, then apply migrations with:

```sh
npm run build
npm run migrate
npm start
```

The database roles `user_preferences_owner` and `user_preferences_app` must
exist before the first migration. Kubernetes creates them idempotently; local
development may create equivalent roles in a disposable database.

## Platform integration

- `manifests/05-postgres-bootstrap.yaml` idempotently creates the dedicated
  database and roles and preserves existing credentials and data.
- Credentials and the existing Oracle SSH tunnel material remain in Vault and
  are projected with External Secrets.
- The migration job records checksums and refuses to alter an already-applied
  migration.
- The deployment runs two API replicas, each with an SSH tunnel sidecar, uses
  `ghcr.io/dotcomrow/user-preferences-service:latest`, and sets
  `imagePullPolicy: Always`.
- Gravitee exposes `/preferences` with Keycloak authentication and publishes
  the OpenAPI document.
- The `hasura` Gravitee tag and `hasura.action.roles=user` label allow the
  existing Gravitee-to-Hasura synchronizer to generate authenticated Hasura
  actions from the OpenAPI operations.
- Preference CRUD is deliberately synchronous. It does not publish Kafka
  commands because callers need the authoritative updated object in the same
  request and no independent downstream work is started.

## Validation

```sh
npm run typecheck
npm test
npm run build
kubectl apply --dry-run=client -f manifests/
```

The Kubernetes manifests only declare desired state. Applying them is outside
the local implementation workflow and must go through the normal GitOps review
and Argo CD rollout.

## License

Original work in this repository is licensed under the
[GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`).
Third-party materials and files with separate license notices retain their own terms.
