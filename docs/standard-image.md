# Standard image

The Default image is the Dockerfile future machines start from, across all
projects. Edit, save or reset it in Settings → Plugins → Modal Sandbox, or
through the CLI:

```sh
bb modal image show > Dockerfile
bb modal image set --file ./Dockerfile
bb modal image show --json
bb modal image reset
```

## What a definition may contain

Only one `FROM` followed by `RUN`, `ENV`, `WORKDIR`, or `USER` is supported.
Comments and line breaks are preserved. There is no build context, `COPY`,
`ADD`, or multi-stage build. Invalid definitions leave the saved version
unchanged. Definitions are limited to 65,536 characters.

Saving or resetting does not build or allocate compute; existing machines and
their snapshots are unaffected. The last saved definition applies to new
launches. The override is stored by this plugin and survives reloads; reset
uses the bundled Dockerfile from the installed plugin version. Editing needs no
Modal credentials.

`--file` resolves relative to the invoking CLI directory. In a bb thread it
reads from that thread's host; without thread context it reads on the server's
primary host. Remote callers without thread context can use the typed RPC with
file text. All commands accept `--json` as the final flag. `image.definition`,
`image.set` (input `{dockerfile}`), and `image.reset` are available through
`modalRpcContract` and `sdk.plugins.callRpc`. They return
`{dockerfile, customized}`.

## The bundled Dockerfile

The plugin ships a [Dockerfile](../Dockerfile) with Debian, Node.js, Git and the
GitHub CLI, build tools, Python, bubblewrap, ripgrep, jq, Tailscale (pinned and
SHA-256 checked), pnpm, Pi, Codex and Claude Code. It contains no bb daemon,
project files, enrollment state or credentials.

## Builds and caching

The image is named by the Dockerfile's SHA-256 and reused within the Modal
account. The first launch builds and publishes it automatically; later launches
reuse it. Changing the Dockerfile creates a new image version for future
machines. Modal also caches build layers. There is no project recipe, uploaded
context, smoke-test gate or image promotion.

Machine creation reports image preparation and allocation progress. Build
failures surface on the machine launch and may be retried. Cancelling a launch
prevents subsequent sandbox allocation; an image build already submitted to
Modal can finish and remain cached. Shared standard images are not removed with
a machine.

## Bootstrap and project setup

Core prepares enrollment before allocation. As soon as the sandbox ID is known,
the plugin awaits a durable resource checkpoint before bootstrap, so
cancellation cleanup does not need to allocate or enroll again. Core installs
the matching bb daemon on demand using Modal exec, enrolls the machine and waits
for its connection. Restore uses the same bootstrap API, reusing an enrolled
daemon from the snapshot when available. Bootstrap credentials travel through
stdin and are never persisted in machine resources. Core owns machine access
grants and runtime credential injection.

Core clones the selected project and runs its `.bb-env-setup.sh`. Use that hook
to install project dependencies and start services; failures remain visible in
the launch logs. The hook must be idempotent because it runs again after
filesystem restore. Environment teardown uses the core `.bb-env-teardown.sh`
hook. Attached, user-maintained checkouts skip owned-environment hooks.
`.worktreeinclude` does not apply to fresh clones; configure runtime files and
secrets through core Machine environment settings.
