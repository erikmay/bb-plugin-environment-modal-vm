# Changelog

## 0.4.5 - 2026-12-31

### Patch Changes

- Update the tools in the default Modal image: GitHub CLI 2.108.0 from its own releases (Debian's is too old for current issue and PR fields), pnpm 12.26.0, Pi 1.8.0, Codex 0.174.0 and Claude Code 2.1.337.

## 0.4.4 - 2026-12-27

### Patch Changes

- Upgrade default Modal sandbox Dockerfile base image to `node:26.15.1-bookworm-slim`, bump `engines.node` to `>=26.15.1`, and update `@types/node` to `^26.6.12`.

## 0.4.3 - 2026-12-14

- Requires bb ≥ 0.52 (plugin SDK ≥ 0.6.255); built against plugin SDK 0.6.321.

## 0.4.2 - 2026-12-04

- README in the shared plugin schema; standard image, lifecycle, Tailscale
  and image debugging moved to `docs/`.
- Listing: shorter overview and keywords; screenshots retaken in light mode.

## 0.4.1 - 2026-12-03

- Tailnet join works with bb's Tailscale plugin alone: when Settings →
  Machines → Server URL is empty, the sandbox checks the first available private
  route (the Tailscale plugin's Serve address) instead of no address. bb
  fills `machineServerUrl` only from the manual route, so a Tailscale-only
  setup without a manual route failed with "Set the bb server address machines use" (`server-url.ts`).

## 0.4.0 - 2026-12-02

- Requires bb 0.51 or later: `@get-bb/plugin-sdk` 0.6.216 (was 0.6.157),
  `engines.bb` `>=0.51`, `engines.bbPluginSdk` `>=0.6.216`. Rechecked against
  upstream at get-bb/bb `4d7a9af` (bb 0.51.0): no functional upstream changes
  to port, vendored registry components unchanged. The test host fixture has
  `route` again, as upstream.
- Failed sandbox creates, cleanups and removals are now also written to
  `bb plugin logs environment-modal-vm` (bb records thrown failures there
  itself, but these are returned as results). Suspend and resume failures
  were already logged by bb.
- Marketplace listing: plugin name "Modal Sandbox" (without
  "[Experimental]"), a new description, category `cloud-and-remote`, search
  tags, `PLUGIN_OVERVIEW.md`, two screenshots, and `repository`, `homepage`
  and `bugs` pointing at github.com/erikmay/bb-plugin-environment-modal-vm.
  The README installs from that repository.

## 0.3.1 - 2026-12-02

- Fix (also in upstream): saving sandbox presets or images stored the
  unchanged Default Dockerfile as a customization, so later plugin versions'
  bundled Dockerfile (e.g. a new Tailscale pin) no longer applied. Saving the
  bundled Dockerfile now clears the customization instead.

## 0.3.0 - 2026-12-02

- Tailscale: new settings `tailscaleOAuthClientId`,
  `tailscaleOAuthClientSecret` and `tailscaleTags` (same as the exe.dev
  plugin). When set, every new or restored sandbox joins your tailnet as an
  ephemeral node with its own single-use, pre-approved, tagged, five-minute
  auth key before bb bootstraps, so a bb server served only on the tailnet
  works. The key reaches the sandbox on stdin, never on a command line or
  disk; tailscaled keeps its state in memory, so no node key lands in a
  snapshot. Suspend, remove and cleanup run `tailscale logout` first.
- Modal sandboxes run in gVisor, which refuses the TUN flags Tailscale's
  kernel mode needs (`IFF_VNET_HDR`), so tailscaled uses userspace
  networking: a local forwarder (`tailscale nc`) serves the bb server's
  hostname via `/etc/hosts`. Only bb's own traffic uses the tailnet.
- The bundled Dockerfile installs Tailscale 1.104.7 (static build,
  SHA-256 checked for amd64 and arm64); the runtime install, kept for custom
  images, uses the same pinned build instead of "latest".
- Plugin name without "(fork)".

## 0.2.0 - 2026-12-02

- Forked from bb's built-in `environment-modal-sandbox` 0.1.0
  (get-bb/bb `4d7a9af`; last functional change `02239e9`, as shipped in
  bb 0.50.1). Plugin id `environment-modal-vm`; provider ids unchanged.
- Projectless threads ("No project") can run in a Modal sandbox: a second
  environment, `modal-sandbox-workspace`, pairs the Modal machine provider
  with bb's built-in Personal workspace.
- Builds outside the monorepo: UI components vendored from bb's component
  registry, SDK pinned to `@get-bb/plugin-sdk` 0.6.157 (bb 0.50.1).
