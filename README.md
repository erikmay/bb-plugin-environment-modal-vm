# Modal Sandbox

Run each bb thread in its own Modal cloud sandbox that snapshots and stops after 15 idle minutes, with or without a project.

![Size presets for a new Modal sandbox in the bb composer](screenshots/composer-size-presets.png)

Threads run in a fresh cloud sandbox in your Modal account instead of on your
own computer: with your project checked out, or with a personal workspace for a
thread without a project. An idle sandbox is saved as a snapshot and stopped;
your next message starts it again from that snapshot. This is a fork of bb's
built-in Modal Sandbox plugin (`plugins/environment-modal-sandbox` in
[get-bb/bb](https://github.com/get-bb/bb)) and replaces it.

## What you get

- **Modal Sandbox in the environment picker:** for a project, and (new in the
  fork) for "No project", where bb's Personal workspace runs in a new sandbox.
- **Snapshot on idle:** after 15 idle minutes (configurable, or off) the
  sandbox's filesystem is saved and compute stops; resume restores it.
- **Sizes and images:** named CPU and memory presets, the bundled Dockerfile,
  your own Dockerfiles or existing Modal images. With more than one, the
  composer shows a picker.
- **Tailnet join (fork):** optional, for a bb server reachable only over
  Tailscale; each sandbox joins as an ephemeral node and leaves before it stops.
- **`bb modal`:** test the account, edit and build the image, and try it in a
  30-minute debug sandbox.
- **Failures in `bb plugin logs` (fork):** failed sandbox creates, cleanups and
  removals are logged, not only shown on the machine.

![Sandbox size presets and the Default image's Dockerfile in the plugin settings](screenshots/settings-sizes-and-images.png)

## Requirements

- bb ≥ 0.52, with bb's built-in Modal Sandbox plugin disabled: both use the
  provider ids `modal-sandbox` / `modal-sandbox-workspace` and the `bb modal`
  command.
- A Modal account and API token. Image builds and running sandboxes are billed
  as Modal usage; installing or connecting the plugin provisions nothing.
- A route from the sandbox to your bb server (Settings → Machines → Server URL,
  bb connect, or Tailscale).
- For project threads: a Git remote for the project and credentials to clone
  it.
- Agent logins on the sandbox, for example bb's Account Pooler or
  `CLAUDE_CODE_OAUTH_TOKEN` in Settings → Environment variables.
- Optional: a Tailscale account and an OAuth client with the `auth_keys` scope.

## Install

Disable the built-in plugin first:

    bb plugin disable environment-modal-sandbox

From the bb marketplace (bb-community):

    bb plugin install environment-modal-vm

Or straight from GitHub:

    bb plugin install git:https://github.com/erikmay/bb-plugin-environment-modal-vm.git

Then set `tokenId` and `tokenSecret` in Settings → Plugins → Modal Sandbox
(settings belong to the plugin id, so values from the built-in do not carry
over; plugin storage with the saved Dockerfile, presets and images also starts
empty). Check the connection with `bb modal account inspect`. To go back:
`bb plugin remove environment-modal-vm && bb plugin enable environment-modal-sandbox`.

## Settings

| Setting                      | Default          | Meaning                                                                                        |
| ---------------------------- | ---------------- | ---------------------------------------------------------------------------------------------- |
| `tokenId`                    | –                | Token id half of a Modal API token (secret)                                                    |
| `tokenSecret`                | –                | Token secret half of the same token (secret)                                                   |
| `appName`                    | `bb-sandboxes`   | Modal app the sandboxes are created in                                                         |
| `idleMinutes`                | `15`             | Snapshot and stop after this many idle minutes; 0 keeps it running until Modal's 24-hour limit |
| `tailscaleOAuthClientId`     | empty            | Optional Tailscale OAuth client for the tailnet join                                           |
| `tailscaleOAuthClientSecret` | empty            | Its secret, `tskey-client-…` (secret)                                                          |
| `tailscaleTags`              | `tag:bb-sandbox` | Comma-separated tags every sandbox joins with                                                  |

The plugin page also has **Sandbox sizes** (named CPU and memory presets;
without one, sandboxes reserve 1 CPU and 2 GiB) and **Images** (the bundled
Default Dockerfile first, then named Dockerfiles or Modal image IDs). One or
zero choices use the default without a composer chip; several share one chip.
Settings are read on every use, so changes apply without a reload.

## How it works

bb creates the sandbox from the selected image, installs its daemon there over
Modal exec, and connects it back to your bb server; for project threads it
clones the project and runs its `.bb-env-setup.sh`. The image is named by the
Dockerfile's SHA-256, built on first use and reused within the Modal account.
See [docs/standard-image.md](docs/standard-image.md).

A pause (manual, or after the idle time) stops the daemon, snapshots the
filesystem and terminates compute; a resume starts a new sandbox from that
snapshot without rerunning setup. Modal stops any sandbox after 24 hours, with
no guaranteed final snapshot, so pause long-running work before then. A sandbox
created with a thread is removed with its snapshots when its last thread is
archived. See [docs/lifecycle.md](docs/lifecycle.md).

### Tailscale

With a Tailscale OAuth client set, every new or restored sandbox joins your
tailnet with a single-use, five-minute key sent on stdin, and runs
`tailscale logout` before it is paused or removed. gVisor rules out Tailscale's
kernel mode, so `tailscaled` uses userspace networking with a local
`tailscale nc` forwarder for the bb server's hostname only. Details in
[docs/tailscale.md](docs/tailscale.md).

## CLI

    bb modal account inspect                   Test the configured Modal account
    bb modal image show | set --file F | reset Read or change the Default Dockerfile
    bb modal image build                       Build or reuse the saved image
    bb modal sandbox run | exec | stop         Use a 30-minute debug sandbox
    bb modal machine inspect HOST_ID           Show Modal compute and last snapshot

Every command accepts `--json`. Machines can also be created with
`bb machine create --provider modal-sandbox --json`, optionally with
`{"preset":"Large","image":"Node 22"}`, and threads with
`bb thread spawn --environment-provider modal-sandbox` (or
`modal-sandbox-workspace` without a project). The same operations are typed
RPCs in `modalRpcContract`. See [docs/debug-an-image.md](docs/debug-an-image.md)
and the [agent skill](skills/modal-sandboxes/SKILL.md).

## Notes

- Built on bb's experimental machine and environment provider APIs, so a bb
  update can require a plugin update.
- The fork keeps upstream's provider ids and `bb modal` command so upstream
  changes stay easy to port; see [CHANGELOG.md](CHANGELOG.md) for the upstream
  commit it tracks.

### Logo and trademark

The bundled `modal-logo.svg` is an unmodified copy of
[`Modal-IconMark-Dark-OneColor.svg`](https://drive.google.com/file/d/1JvQGLrZsQvnpZu5DmUafxXPGHXDk6TsI/view),
the web one-color icon mark in [Modal's official brand
assets](https://modal.com/brand); bb supplies the visible color through its
icon mask. Modal's brand-asset folder publishes no separate license or
attribution file. Modal and its logo are trademarks of Modal Labs, Inc., and
Modal's [terms](https://modal.com/legal/terms) reserve its intellectual-property
rights. The mark is bundled only to identify the service this plugin integrates
with; no license to reuse it separately is granted or implied.

## Development

    pnpm install
    pnpm check
    pnpm build
    bb plugin install . --yes

## License

MIT © Erik May (fork changes) and Michael Yong (bb upstream); see
[LICENSE](LICENSE).
