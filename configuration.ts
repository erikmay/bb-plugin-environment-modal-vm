export const SETTING_DESCRIPTORS = {
  tokenId: {
    type: "string",
    secret: true,
    label: "Modal token id",
    description:
      "The token id half of a Modal API token (modal token new writes one to ~/.modal.toml).",
  },
  tokenSecret: {
    type: "string",
    label: "Modal token secret",
    secret: true,
    description: "The token secret half of the same Modal API token.",
  },
  appName: {
    type: "string",
    label: "Modal app name",
    description: "The Modal app the sandboxes are created in.",
    default: "bb-sandboxes",
  },
  idleMinutes: {
    type: "number",
    label: "Hibernate after idle (minutes)",
    description:
      "Snapshot and stop an idle sandbox after this long. Use 0 to keep it running until Modal's 24-hour sandbox limit.",
    default: 15,
  },
  tailscaleOAuthClientId: {
    type: "string",
    label: "Tailscale OAuth client ID",
    description:
      "Optional, needed when the bb server is reachable only over Tailscale. With the secret below, every sandbox joins your tailnet as an ephemeral node with its own single-use, five-minute auth key. The client needs the auth_keys scope and must own the tags below.",
    default: "",
  },
  tailscaleOAuthClientSecret: {
    type: "string",
    secret: true,
    label: "Tailscale OAuth client secret",
    description: "The secret of the OAuth client above (tskey-client-…).",
    default: "",
  },
  tailscaleTags: {
    type: "string",
    label: "Tailscale tags",
    description:
      "Comma-separated tags every sandbox joins with. Your tailnet policy should let them reach only the bb server.",
    default: "tag:bb-sandbox",
  },
} as const;

export interface TailnetSettings {
  clientId: string;
  clientSecret: string;
  tags: readonly string[];
}

export interface ResolvedSettings {
  tokenId: string;
  tokenSecret: string;
  appName: string;
  idleMs: number | null;
  tailnet: TailnetSettings | null;
}

export type SettingsResolution =
  | { ok: true; settings: ResolvedSettings }
  | { ok: false; message: string };

export interface RawSettings {
  tokenId: string | undefined;
  tokenSecret: string | undefined;
  appName: string;
  idleMinutes: number;
  tailscaleOAuthClientId?: string | undefined;
  tailscaleOAuthClientSecret?: string | undefined;
  tailscaleTags?: string | undefined;
}

export const SANDBOX_LIFETIME_MS = 24 * 60 * 60_000;
export const DEFAULT_SANDBOX_SIZE = { cpu: 1, memoryMiB: 2048 } as const;
const MAX_IDLE_MINUTES = 24 * 60;

export function resolveSettings(raw: RawSettings): SettingsResolution {
  const tokenId = (raw.tokenId ?? "").trim();
  const tokenSecret = (raw.tokenSecret ?? "").trim();
  const missing: string[] = [];
  if (tokenId.length === 0) missing.push("tokenId");
  if (tokenSecret.length === 0) missing.push("tokenSecret");
  if (missing.length > 0) {
    return {
      ok: false,
      message: `Set ${missing.join(" and ")} in the plugin's settings.`,
    };
  }
  const appName = raw.appName.trim();
  if (appName.length === 0) {
    return { ok: false, message: "The app name must not be blank." };
  }
  if (
    !Number.isInteger(raw.idleMinutes) ||
    raw.idleMinutes < 0 ||
    raw.idleMinutes > MAX_IDLE_MINUTES
  ) {
    return {
      ok: false,
      message: `idleMinutes must be a whole number between 0 and ${MAX_IDLE_MINUTES}, not ${raw.idleMinutes}.`,
    };
  }
  const tailnet = resolveTailnet(raw);
  if (!tailnet.ok) return tailnet;
  return {
    ok: true,
    settings: {
      tokenId,
      tokenSecret,
      appName,
      idleMs: raw.idleMinutes === 0 ? null : raw.idleMinutes * 60_000,
      tailnet: tailnet.value,
    },
  };
}

const TAG_PATTERN = /^tag:[A-Za-z0-9][A-Za-z0-9-]*$/u;

function resolveTailnet(
  raw: RawSettings,
):
  | { ok: true; value: TailnetSettings | null }
  | { ok: false; message: string } {
  const clientId = (raw.tailscaleOAuthClientId ?? "").trim();
  const clientSecret = (raw.tailscaleOAuthClientSecret ?? "").trim();
  if (clientId.length === 0 && clientSecret.length === 0)
    return { ok: true, value: null };
  if (clientId.length === 0 || clientSecret.length === 0) {
    return {
      ok: false,
      message:
        "Set both tailscaleOAuthClientId and tailscaleOAuthClientSecret.",
    };
  }
  if (!clientSecret.startsWith("tskey-client-")) {
    return {
      ok: false,
      message:
        "tailscaleOAuthClientSecret must be an OAuth client secret (tskey-client-…).",
    };
  }
  const tags = (raw.tailscaleTags ?? "tag:bb-sandbox")
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
  if (tags.length === 0 || !tags.every((tag) => TAG_PATTERN.test(tag))) {
    return {
      ok: false,
      message:
        "tailscaleTags must list at least one tag like tag:bb-sandbox; untagged sandboxes would act as you on the tailnet.",
    };
  }
  return { ok: true, value: { clientId, clientSecret, tags } };
}
