# Agent instructions

Fork of bb's built-in Modal Sandbox plugin
(`plugins/environment-modal-sandbox` in https://github.com/get-bb/bb). Keep the
upstream shape so upstream changes stay easy to port; keep fork changes small
and listed in `CHANGELOG.md` and the README's "What the fork changes".

## Fork changes

- `providers/sandbox-backend.ts`, `providers/register.ts`,
  `providers/modal/backend.ts`: `projectlessEnvironmentDescription` registers
  `<id>-workspace` (Modal machine + `personal-workspace`). Same code as the
  exe.dev plugin (`../bb-plugin-environment-exe-dev`).
- `package.json`: own plugin id `environment-modal-vm` (bundled ids are
  reserved), no workspace packages, SDK pinned to the running bb.
- `components/`, `lib/`, `hooks/`: vendored from bb's component registry
  (`packages/plugin-registry/r`), not edited by hand.
- `server.test.ts`: fixture without `route` (SDK 0.6.188+ only).

## Working on it

```sh
npm install --legacy-peer-deps
npm run typecheck && npm test
npm run build && bb plugin reload environment-modal-vm
```

To check end to end: start a thread with "No project" + "Modal Sandbox", let
the agent run `hostname; pwd`, pause and resume (`bb machine suspend|resume`),
archive it and confirm the machine is gone (`bb machine list`). Creating
sandboxes costs Modal usage.

## Syncing with upstream

1. Partial-clone get-bb/bb and diff `plugins/environment-modal-sandbox`
   against the commit in `CHANGELOG.md`.
2. Port changes; re-vendor registry items the way bb's
   `scripts/check-plugin-forks.mjs` does (`scripts/lib/plugin-fork.mjs`).
3. After a bb upgrade: `bb plugin types`, `npm install`, fix typecheck.
