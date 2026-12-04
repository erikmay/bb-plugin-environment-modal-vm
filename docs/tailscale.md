# Tailscale

For a bb server reachable only on your tailnet, set a Tailscale OAuth client in
Settings → Plugins → Modal Sandbox: `tailscaleOAuthClientId`,
`tailscaleOAuthClientSecret` and `tailscaleTags` (default `tag:bb-sandbox`).
The client needs the `auth_keys` scope and must own the tags; your tailnet
policy should let those tags reach only the bb server. Without a client the
plugin behaves exactly as bb's built-in Modal Sandbox.

## Joining and leaving

Every new or restored sandbox joins as an ephemeral, pre-approved, tagged node
with its own single-use, five-minute auth key. The key reaches the sandbox on
stdin, never on a command line or disk. `tailscaled` keeps its state in
memory, so no node key lands in a snapshot and every restore joins again. The
join happens after the resource checkpoint and before bb bootstraps; provisioning
logs show "Connecting the sandbox to the tailnet…". Suspend, remove and cleanup
run `tailscale logout` first; leaving never blocks a stop.

## Which address the sandbox uses

The sandbox reaches bb at Settings → Machines → Server URL if set, else at the
first available private route, such as the Serve address of bb's Tailscale
plugin (`bb plugin install tailscale`, `bb tailscale setup`). Either must use a
hostname such as `https://bb.<tailnet>.ts.net`.

## Userspace networking

Modal sandboxes run in gVisor, which refuses the TUN flags Tailscale's kernel
mode needs (`IFF_VNET_HDR`), so `tailscaled` runs with userspace networking. A
small forwarder on `127.0.0.1:<port>` (`tailscale nc`) plus an `/etc/hosts`
entry make the server's hostname reach bb over the tailnet with TLS untouched;
everything else in the sandbox uses Modal's network as before.

Tailscale 1.104.7 is in the bundled Dockerfile (static build, SHA-256 checked
for amd64 and arm64). For custom images without Tailscale, the plugin installs
the same pinned build at startup.
