# Changelog

## 0.2.0 — 2026-12-02

- Forked from bb's built-in `environment-modal-sandbox` 0.1.0
  (get-bb/bb `4d7a9af`; last functional change `02239e9`, as shipped in
  bb 0.50.1). Plugin id `environment-modal-vm`; provider ids unchanged.
- Projectless threads ("No project") can run in a Modal sandbox: a second
  environment, `modal-sandbox-workspace`, pairs the Modal machine provider
  with bb's built-in Personal workspace.
- Builds outside the monorepo: UI components vendored from bb's component
  registry, SDK pinned to `@get-bb/plugin-sdk` 0.6.157 (bb 0.50.1).
