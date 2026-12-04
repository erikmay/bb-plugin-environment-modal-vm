# Debug an image

Build the saved image and try it in a short-lived debug sandbox before you use
it for machines:

```sh
bb modal image build --json
bb modal sandbox run --json
bb modal sandbox exec SANDBOX -- bash -lc 'node --version && which git'
bb modal sandbox exec SANDBOX --json -- bash -lc 'exit 7'
bb modal sandbox stop SANDBOX --json
```

## Build

Build uses the saved Dockerfile and the same account-wide image cache as machine
creation. It returns the image ID and the final 65,536 characters of build logs
when finished; failures include captured logs and the vendor error. Build logs
are collected through Modal 0.10's gRPC middleware because its image builder
does not forward them. This adapter is tied to the pinned vendor SDK. Output is
not streamed to the CLI. An already submitted build can finish after CLI
cancellation.

## Run

Run builds or reuses that image and returns `sandboxId`, `imageId`, `expiresAt`
and build `logs`. Debug sandboxes expire after 30 minutes, use Modal's default
CPU and memory, and contain no injected bb credentials, daemon, project clone or
setup hook. They are separate from bb machines and do not snapshot. Files and
running processes remain between exec calls until stop or expiry. Copy
successful fixes into the Dockerfile, save it, and run a new sandbox to verify
them.

## Exec and stop

Exec passes arguments after `--` literally. Use `bash -lc` for shell
expressions. Place bb's `--json` before `--`; command flags after it belong to
the command. Commands have a 60-second timeout and output is capped at 128 KiB
per stream with a truncation marker. Plain output preserves stdout/stderr and
the command exit code; JSON returns `{exitCode,stdout,stderr}` with the same CLI
exit status.

Stopping is idempotent for known debug sandboxes. Exec and stop only accept
sandboxes created by this plugin's debug workflow in the original Modal
account; they cannot target arbitrary sandboxes or provider-managed machines.
Stop removes compute without deleting the shared cached image. Expired IDs
remain recognizable.

## SDK

SDK clients use `sdk.plugins.callRpc` with `modalRpcContract`:
`image.build({})`, `sandbox.run({})`, `sandbox.exec({sandboxId,command})`, and
`sandbox.stop({sandboxId})`. Build and run incur Modal usage.
