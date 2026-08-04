# GitHub Releases v2 Authentication

Version 1 deliberately supports public GitHub repositories without authentication. It does not request `secure.vault` and never sends an authorization header.

## Deferred approaches

### Fine-grained personal access token

- Accept a user-provided fine-grained token through a host-rendered authentication flow.
- Store it only under a plugin-owned `secure.vault` key.
- Request read-only access to repository contents for explicitly selected repositories.
- Never expose the token through configuration, paths, metadata, logs, errors, or package contents.

This is the smallest v2 path for private repositories and higher authenticated API limits.

### GitHub OAuth device flow

- Register an OAuth or GitHub App with device flow enabled.
- Present the GitHub verification URL and one-time user code through Plugin UI v2.
- Poll at GitHub's required interval until authorization succeeds or expires.
- Store the resulting access token only in `secure.vault`.

This provides the strongest consumer UX, but introduces application registration, authorization lifecycle, revocation, and token-expiration concerns.

## v2 decision criteria

Choose the authentication model only after validating demand for private repositories, multi-user distribution, token revocation, and organization policy support. Authentication must remain optional so public browsing continues to work without credentials.

