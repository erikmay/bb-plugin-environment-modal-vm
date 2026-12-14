Keep agents off your own computer: every thread gets a fresh cloud sandbox in your Modal account, with your project checked out or, for a thread without a project, a personal workspace. This is a fork of bb's built-in Modal Sandbox plugin and replaces it.

## What you get

- Modal Sandbox in the new-thread environment picker, for a project or for "No project".
- A snapshot and stop after 15 idle minutes (configurable, or off); your next message resumes the sandbox.
- CPU and memory presets and several images (the bundled Dockerfile with Node.js, Git, Python, Claude Code, Codex and Pi, your own Dockerfiles, or Modal image IDs), picked in the composer.
- `bb modal` to test the account, build the image and try it in a 30-minute debug sandbox.

## How it works

bb creates the sandbox, installs its daemon there and connects it back to your bb server. A pause snapshots the filesystem and stops compute; a resume starts a new sandbox from that snapshot. Modal stops any sandbox after 24 hours, so pause long work before then. For a bb server reachable only on your tailnet, a Tailscale OAuth client lets each sandbox join as an ephemeral node that leaves before it stops.

## Requirements

- bb 0.52 or later, with bb's built-in Modal Sandbox plugin disabled.
- A Modal account and API token. Image builds and running sandboxes are billed as Modal usage.
- A route from the sandbox to your bb server: a server URL, bb connect, or Tailscale (optional; needs a Tailscale account and an OAuth client).
- Agent logins on the sandbox, for example bb's Account Pooler or an environment variable.
- The plugin uses bb's experimental machine provider API, so a bb update can require a plugin update.
