import { describe, expect, it } from "vitest";
import { resolveSettings, type RawSettings } from "./configuration.js";

function settings(overrides: Partial<RawSettings> = {}): RawSettings {
  return {
    tokenId: "token-id",
    tokenSecret: "token-secret",
    appName: "bb-sandboxes",
    idleMinutes: 15,
    ...overrides,
  };
}

describe("idle hibernation", () => {
  it("defaults to a concrete delay and allows disabling it", () => {
    expect(resolveSettings(settings())).toMatchObject({
      ok: true,
      settings: { idleMs: 15 * 60_000 },
    });
    expect(resolveSettings(settings({ idleMinutes: 0 }))).toMatchObject({
      ok: true,
      settings: { idleMs: null },
    });
  });

  it("rejects a delay outside the supported range", () => {
    expect(resolveSettings(settings({ idleMinutes: 1.5 }))).toEqual({
      ok: false,
      message:
        "idleMinutes must be a whole number between 0 and 1440, not 1.5.",
    });
  });
});

describe("tailnet", () => {
  it("is off without an OAuth client", () => {
    expect(resolveSettings(settings())).toMatchObject({
      ok: true,
      settings: { tailnet: null },
    });
  });

  it("resolves an OAuth client with trimmed tags", () => {
    expect(
      resolveSettings(
        settings({
          tailscaleOAuthClientId: " client ",
          tailscaleOAuthClientSecret: "tskey-client-abc",
          tailscaleTags: "tag:bb-sandbox, tag:modal",
        }),
      ),
    ).toMatchObject({
      ok: true,
      settings: {
        tailnet: {
          clientId: "client",
          clientSecret: "tskey-client-abc",
          tags: ["tag:bb-sandbox", "tag:modal"],
        },
      },
    });
  });

  it("rejects half a client, a non-client secret and untagged joins", () => {
    expect(
      resolveSettings(settings({ tailscaleOAuthClientId: "client" })),
    ).toMatchObject({ ok: false });
    expect(
      resolveSettings(
        settings({
          tailscaleOAuthClientId: "client",
          tailscaleOAuthClientSecret: "tskey-auth-abc",
        }),
      ),
    ).toMatchObject({ ok: false });
    expect(
      resolveSettings(
        settings({
          tailscaleOAuthClientId: "client",
          tailscaleOAuthClientSecret: "tskey-client-abc",
          tailscaleTags: "bb-sandbox",
        }),
      ),
    ).toMatchObject({ ok: false });
  });
});
