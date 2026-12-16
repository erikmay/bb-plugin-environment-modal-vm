import type { PluginMachineProviderProgress } from "@get-bb/plugin-sdk/machine-provider";
import type { TailnetSettings } from "../../configuration.js";
import type { ModalSandboxHandle } from "./client.js";

const API = "https://api.tailscale.com/api/v2";
const KEY_EXPIRY_SECONDS = 300;
const REQUEST_TIMEOUT_MS = 30_000;
const SETUP_TIMEOUT_MS = 180_000;
const JOIN_TIMEOUT_MS = 150_000;
const LEAVE_TIMEOUT_MS = 20_000;
const SOCKET = "/var/run/tailscale/tailscaled.sock";

/**
 * The Tailscale build installed when the image lacks it; same version and
 * checksums as the bundled Dockerfile. Bump both together.
 */
export const TAILSCALE_VERSION = "1.104.7";
const TAILSCALE_SHA256 = {
  amd64: "e56693ff74a64f2591b7e819c280635a100aae1ddfb0ef058fcd052b7cd8d16c",
  arm64: "d6bed2720310b328b861f943d7b4016c5358a9bad60575eb51e8143b79068484",
} as const;

export type Fetch = typeof fetch;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * A fresh auth key for one join: single use, ephemeral, pre-approved, tagged,
 * valid for five minutes. An agent runs in the sandbox as root and can read
 * whatever reaches it, so only a key that the join spends and that expires
 * minutes later is worth sending.
 */
export async function authKeyForJoin(
  tailnet: TailnetSettings,
  options: { fetch?: Fetch; signal?: AbortSignal } = {},
): Promise<string> {
  const fetchImpl = options.fetch ?? fetch;
  const signal = AbortSignal.any([
    options.signal ?? new AbortController().signal,
    AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  ]);
  const tokenResponse = await fetchImpl(`${API}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: tailnet.clientId,
      client_secret: tailnet.clientSecret,
      grant_type: "client_credentials",
    }),
    signal,
  });
  if (!tokenResponse.ok) {
    throw new Error(
      `Tailscale refused the OAuth client (HTTP ${tokenResponse.status}). Check tailscaleOAuthClientId and tailscaleOAuthClientSecret.`,
    );
  }
  const tokenBody: unknown = await tokenResponse.json();
  const accessToken = isRecord(tokenBody) ? tokenBody.access_token : undefined;
  if (typeof accessToken !== "string")
    throw new Error("Tailscale returned no OAuth access token.");
  const keyResponse = await fetchImpl(`${API}/tailnet/-/keys`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      capabilities: {
        devices: {
          create: {
            reusable: false,
            ephemeral: true,
            preauthorized: true,
            tags: tailnet.tags,
          },
        },
      },
      expirySeconds: KEY_EXPIRY_SECONDS,
      // Tailscale allows only letters, digits, spaces and dashes here.
      description: "bb Modal sandbox",
    }),
    signal,
  });
  if (!keyResponse.ok) {
    const detail = await apiMessage(keyResponse);
    throw new Error(
      `Tailscale did not create an auth key (HTTP ${keyResponse.status}${detail}). The OAuth client needs the auth_keys scope and must own ${tailnet.tags.join(", ")}.`,
    );
  }
  const keyBody: unknown = await keyResponse.json();
  const key = isRecord(keyBody) ? keyBody.key : undefined;
  if (typeof key !== "string" || !key.startsWith("tskey-auth-")) {
    throw new Error("Tailscale returned no auth key.");
  }
  return key;
}

/** Tailscale's own error message, e.g. ": invalid description" (never secrets). */
async function apiMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    return isRecord(body) && typeof body.message === "string"
      ? `: ${body.message.slice(0, 200)}`
      : "";
  } catch {
    return "";
  }
}

export interface TailnetServer {
  url: string;
  host: string;
  port: string;
}

/**
 * The bb server address a sandbox reaches over the tailnet. Modal sandboxes
 * run in gVisor, which refuses the TUN flags Tailscale needs, so tailscaled
 * runs with userspace networking and the server's hostname is pointed at a
 * local forwarder; that needs a hostname (MagicDNS or your own), not an IP.
 */
export function tailnetServer(serverUrl: string | null): TailnetServer {
  if (serverUrl === null || serverUrl.trim().length === 0) {
    throw new Error(
      "Set the bb server address machines use (Settings → Machines → Server URL, or bb's Tailscale plugin with `bb tailscale setup`) before Modal sandboxes join the tailnet.",
    );
  }
  let url: URL;
  try {
    url = new URL(serverUrl);
  } catch {
    throw new Error(`The bb server URL ${serverUrl} is not a URL.`);
  }
  const host = url.hostname;
  if (
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/iu.test(
      host,
    ) ||
    /^[\d.]+$/u.test(host)
  ) {
    throw new Error(
      `Modal sandboxes reach the bb server through a local forwarder and need a hostname in its URL (e.g. https://bb.<tailnet>.ts.net), not ${host}.`,
    );
  }
  const port = url.port || (url.protocol === "https:" ? "443" : "80");
  return { url: url.toString(), host, port };
}

/** Tailscale hostnames allow letters, digits and dashes, up to 63 characters. */
export function tailnetHostname(key: string): string {
  const suffix = key
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "");
  return `bb-modal-${suffix}`.slice(0, 63).replace(/-+$/u, "");
}

// Forwards 127.0.0.1:<port> to <host>:<port> on the tailnet with `tailscale
// nc`, one process per connection. Only the bb server is forwarded; the rest
// of the sandbox's traffic stays on Modal's network.
const FORWARDER = `const net = require("node:net");
const { spawn } = require("node:child_process");
const [host, port, socket] = process.argv.slice(2);
net.createServer((client) => {
  const nc = spawn("tailscale", ["--socket=" + socket, "nc", host, port], { stdio: ["pipe", "pipe", "ignore"] });
  const close = () => { client.destroy(); nc.kill(); };
  client.on("error", close).on("close", () => nc.kill());
  nc.on("error", close).on("exit", () => client.end());
  nc.stdin.on("error", close);
  client.pipe(nc.stdin);
  nc.stdout.pipe(client);
}).listen(Number(port), "127.0.0.1");
`;

// Prints "online" when tailscaled is connected and the bb server answers
// through the forwarder; otherwise the backend state or "none".
const TAILNET_FUNCS = `sock=${SOCKET}
state() {
  tailscale --socket="$sock" status --json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let d;try{d=JSON.parse(s)}catch{d={}}const b=d.BackendState||"none";process.stdout.write(b==="Running"&&(d.Self||{}).Online?"online":b)})' 2>/dev/null || echo none
}
reachable() { curl -fsS -o /dev/null --max-time 10 "$url"; }`;

/**
 * Installs Tailscale when the image lacks it (the pinned official static
 * build, checked against its SHA-256), starts tailscaled with userspace
 * networking and in-memory state (no node key ever lands in a snapshot), and
 * starts the forwarder with an /etc/hosts entry for the server. Idempotent:
 * a restored snapshot has the binaries but no processes.
 */
export const SETUP_SCRIPT = `set -eu
url="$1"; host="$2"; port="$3"
${TAILNET_FUNCS}
if ! command -v tailscaled >/dev/null 2>&1; then
  echo "Installing Tailscale"
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  case "$(uname -m)" in
    x86_64) arch=amd64; sum=${TAILSCALE_SHA256.amd64} ;;
    aarch64|arm64) arch=arm64; sum=${TAILSCALE_SHA256.arm64} ;;
    *) echo "Tailscale: unsupported CPU architecture $(uname -m)" >&2; exit 2 ;;
  esac
  version=${TAILSCALE_VERSION}
  file="tailscale_\${version}_\${arch}.tgz"
  curl -fsSL --retry 3 -o "$tmp/$file" "https://pkgs.tailscale.com/stable/$file"
  echo "$sum  $tmp/$file" | sha256sum -c - >/dev/null
  tar -xzf "$tmp/$file" -C "$tmp"
  install -m 755 "$tmp/tailscale_\${version}_\${arch}/tailscale" "$tmp/tailscale_\${version}_\${arch}/tailscaled" /usr/local/bin/
fi
mkdir -p /var/run/tailscale /var/lib/bb-tailnet /opt/bb-tailnet
if ! tailscale --socket="$sock" status --json >/dev/null 2>&1; then
  setsid nohup tailscaled --state=mem: --statedir=/var/lib/bb-tailnet --socket="$sock" \\
    --tun=userspace-networking >/var/log/tailscaled.log 2>&1 </dev/null &
  for _ in $(seq 50); do
    tailscale --socket="$sock" status --json >/dev/null 2>&1 && break
    sleep 0.2
  done
fi
cat >/opt/bb-tailnet/forward.cjs <<'FORWARDER'
${FORWARDER}FORWARDER
pidfile=/var/run/bb-tailnet-forward.pid
if ! { [ -f "$pidfile" ] && kill -0 "$(cat "$pidfile")" 2>/dev/null; }; then
  setsid nohup sh -c 'while :; do node /opt/bb-tailnet/forward.cjs "$0" "$1" "$2"; sleep 1; done' \\
    "$host" "$port" "$sock" >/var/log/bb-tailnet-forward.log 2>&1 </dev/null &
  echo $! >"$pidfile"
fi
hosts=$(grep -v "[[:space:]]$host\\$" /etc/hosts || true)
printf '%s\\n127.0.0.1 %s\\n' "$hosts" "$host" >/etc/hosts
result=join
for _ in $(seq 20); do
  s=$(state)
  case "$s" in
    online) if reachable; then result=online; fi; break ;;
    NeedsLogin|NeedsMachineAuth|Stopped|NoState) break ;;
  esac
  sleep 0.5
done
echo "STATE=$result"`;

/** Joins with the auth key from stdin and waits until the server answers. */
export const JOIN_SCRIPT = `set -eu
url="$1"; hostname="$2"; tags="$3"
${TAILNET_FUNCS}
tailscale --socket="$sock" up --reset --force-reauth --auth-key=file:/dev/stdin \\
  --hostname="$hostname" --advertise-tags="$tags" --shields-up \\
  --accept-routes=false --accept-dns=false --timeout=90s
for _ in $(seq 30); do
  if [ "$(state)" = online ] && reachable; then
    echo "tailnet address $(tailscale --socket="$sock" ip -4 | head -n 1)"
    exit 0
  fi
  sleep 1
done
echo "The sandbox joined the tailnet but cannot reach the bb server at $url" >&2
exit 3`;

export interface TailnetJoin {
  /** Mints the auth key; called only when the sandbox must (re)join. */
  authKey: () => Promise<string>;
  tags: readonly string[];
  hostname: string;
  server: TailnetServer;
}

/**
 * Makes sure the sandbox is on the tailnet and reaches the bb server before
 * bb bootstraps its daemon. The auth key is minted only when a join is
 * needed (every new or restored sandbox, since tailscaled keeps its state in
 * memory) and reaches the sandbox on stdin, never on a command line or disk.
 */
export async function ensureTailnet(
  sandbox: ModalSandboxHandle,
  join: TailnetJoin,
  report: PluginMachineProviderProgress,
  signal: AbortSignal,
): Promise<void> {
  report.step("Connecting the sandbox to the tailnet…");
  const { url, host, port } = join.server;
  let output = "";
  const setup = await sandbox.exec(
    ["bash", "-c", SETUP_SCRIPT, "bb-tailnet-setup", url, host, port],
    {
      timeoutMs: SETUP_TIMEOUT_MS,
      signal,
      maxOutputBytes: 64 * 1024,
      onOutput: (chunk) => {
        output += chunk;
        const shown = chunk.replace(/^STATE=.*\n?/gmu, "");
        if (shown.length > 0) report.log(shown);
      },
    },
  );
  if (setup.exitCode !== 0) {
    throw new Error(
      `Installing or starting Tailscale in the sandbox failed (exit ${setup.exitCode}).`,
    );
  }
  if (/^STATE=online$/mu.test(output)) {
    report.log("Already on the tailnet\n");
    return;
  }
  const authKey = await join.authKey();
  signal.throwIfAborted();
  const result = await sandbox.exec(
    [
      "bash",
      "-c",
      JOIN_SCRIPT,
      "bb-tailnet-join",
      url,
      join.hostname,
      join.tags.join(","),
    ],
    {
      timeoutMs: JOIN_TIMEOUT_MS,
      signal,
      stdin: `${authKey}\n`,
      maxOutputBytes: 64 * 1024,
      onOutput: (chunk) => report.log(chunk),
    },
  );
  if (result.exitCode === 3) {
    throw new Error(
      "The sandbox joined the tailnet but cannot reach the bb server. Check the tailnet policy for the sandbox's tags.",
    );
  }
  if (result.exitCode !== 0) {
    throw new Error(
      `Joining the tailnet failed (exit ${result.exitCode}). Check the Tailscale settings of the plugin.`,
    );
  }
}

/**
 * Best effort before a sandbox stops: `tailscale logout` removes its
 * ephemeral node from the tailnet at once instead of 30-60 minutes later.
 * Failures never block the stop.
 */
export async function leaveTailnet(
  sandbox: ModalSandboxHandle,
  signal: AbortSignal,
): Promise<void> {
  try {
    await sandbox.exec(
      [
        "sh",
        "-c",
        `if command -v tailscale >/dev/null 2>&1; then tailscale --socket=${SOCKET} logout >/dev/null 2>&1 || true; fi`,
      ],
      {
        timeoutMs: LEAVE_TIMEOUT_MS,
        signal: AbortSignal.any([
          signal,
          AbortSignal.timeout(LEAVE_TIMEOUT_MS),
        ]),
        maxOutputBytes: 4 * 1024,
      },
    );
  } catch {
    // The sandbox is about to stop; its ephemeral node expires on its own.
  }
}
