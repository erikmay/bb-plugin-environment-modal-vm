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
- `configuration.ts`, `providers/modal/tailnet.ts`, `providers/modal/backend.ts`,
  `server.ts`: optional tailnet join (Tailscale OAuth client, single-use
  ephemeral keys, `tailscale logout` before stop). Mirrors the exe.dev
  plugin's `tailscale.ts`/`ensureTailnet`, but with userspace networking and
  a `tailscale nc` forwarder, because gVisor rejects `IFF_VNET_HDR`.
- `providers/register.ts`: failed create/cleanup/remove results are also
  logged (`bb.log.warn`), so `bb plugin logs` shows them; bb logs only thrown
  failures.
- `package.json`: own plugin id `environment-modal-vm` (bundled ids are
  reserved), no workspace packages, SDK pinned to the running bb (0.6.216,
  bb 0.51).
- `components/`, `lib/`: vendored from bb's component registry
  (`packages/plugin-registry/r`), not edited by hand.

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

## Invariants (tailnet)

- Auth keys are single use, ephemeral, pre-approved, tagged, five minutes;
  they reach the sandbox only on stdin. Never put a key or the OAuth secret
  in argv, files, logs or the machine resource.
- tailscaled state stays in memory (`--state=mem:`): snapshots never carry
  a node key, and every restore rejoins.
- Join after the resource checkpoint and before bb bootstraps; leave after a
  successful snapshot and before terminate. Leaving never blocks a stop.
- Without a Tailscale client the plugin behaves exactly as upstream.

## Syncing with upstream

1. Partial-clone get-bb/bb and diff `plugins/environment-modal-sandbox`
   against the commit in `CHANGELOG.md`.
2. Port changes; re-vendor registry items the way bb's
   `scripts/check-plugin-forks.mjs` does (`scripts/lib/plugin-fork.mjs`).
3. After a bb upgrade: `bb plugin types`, `npm install`, fix typecheck.
