# Agent instructions

Fork of bb's built-in Modal Sandbox plugin
(`plugins/environment-modal-sandbox` in https://github.com/get-bb/bb). Keep the
upstream shape so upstream changes stay easy to port; keep fork changes small
and listed in `CHANGELOG.md`; the README marks fork features "(fork)" and
links reference detail in `docs/`.

## Fork changes

- `providers/sandbox-backend.ts`, `providers/register.ts`,
  `providers/modal/backend.ts`: `projectlessEnvironmentDescription` registers
  `<id>-workspace` (Modal machine + `personal-workspace`). Same code as the
  exe.dev plugin (`../bb-plugin-environment-exe-dev`).
- `server-url.ts`: the address a sandbox checks after joining the tailnet is
  the manual Server URL, else the first available private overlay route
  (Tailscale plugin), because bb fills `machineServerUrl` only from the manual
  route. Same file as the exe.dev plugin's.
- `configuration.ts`, `providers/modal/tailnet.ts`, `providers/modal/backend.ts`,
  `server.ts`: optional tailnet join (Tailscale OAuth client, single-use
  ephemeral keys, `tailscale logout` before stop). Mirrors the exe.dev
  plugin's `tailscale.ts`/`ensureTailnet`, but with userspace networking and
  a `tailscale nc` forwarder, because gVisor rejects `IFF_VNET_HDR`.
- `providers/register.ts`: failed create/cleanup/remove results are also
  logged (`bb.log.warn`), so `bb plugin logs` shows them; bb logs only thrown
  failures.
- `package.json`: own plugin id `environment-modal-vm` (bundled ids are
  reserved), no workspace packages, `engines` pinned to the running bb (SDK 0.6.255,
  bb 0.52); devDependency on the newest SDK from npm.
- `package.json` `bb`/`bbMarketplace`/`keywords`, `PLUGIN_OVERVIEW.md`,
  `screenshots/`: the public marketplace listing (name "Modal Sandbox",
  category `cloud-and-remote`). Keep the description and overview in step.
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

## Storage

Settings, including the secret ones (`tokenId`, `tokenSecret`,
`tailscaleOAuthClientSecret`), live in bb's settings store; bb keeps secret
values as 0600 files in `<dataDir>/plugins/environment-modal-vm/secrets/`.
Presets, images, idle clocks and allocation tracking are kv records. The
plugin keeps no files of its own, so it does not use
`bb.storage.experimental_directory()`; use that for any future cache,
download or export, not for settings.

## Invariants (tailnet)

- Auth keys are single use, ephemeral, pre-approved, tagged, five minutes;
  they reach the sandbox only on stdin. Never put a key or the OAuth secret
  in argv, files, logs or the machine resource.
- tailscaled state stays in memory (`--state=mem:`): snapshots never carry
  a node key, and every restore rejoins.
- Join after the resource checkpoint and before bb bootstraps; leave after a
  successful snapshot and before terminate. Leaving never blocks a stop.
- Without a Tailscale client the plugin behaves exactly as upstream.

## Releasing

Bump `package.json` (minor for features, patch for fixes) with a
`CHANGELOG.md` section, run typecheck, tests, `bb plugin build` and
`bb plugin publish --check`, then tag `vX.Y.Z` on the release commit. The
marketplace reads the listing from the highest `v` tag of
`github.com/erikmay/bb-plugin-environment-modal-vm` (topic `bb-plugin`).
Never move a tag.

## Syncing with upstream

1. Partial-clone get-bb/bb and diff `plugins/environment-modal-sandbox`
   against the commit in `CHANGELOG.md`.
2. Port changes; re-vendor registry items the way bb's
   `scripts/check-plugin-forks.mjs` does (`scripts/lib/plugin-fork.mjs`).
3. After a bb upgrade: `bb plugin types`, `npm install`, fix typecheck.
