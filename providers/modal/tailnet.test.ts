import type { PluginMachineProviderProgress } from "@get-bb/plugin-sdk/machine-provider";
import { describe, expect, it, vi } from "vitest";
import type { ResolvedSettings } from "../../configuration.js";
import type { ModalLaunchOptionsStore } from "../../launch-options.js";
import { createModalSandboxBackend } from "./backend.js";
import type {
  ModalSandboxClient,
  ModalSandboxExecResult,
  ModalSandboxHandle,
} from "./client.js";
import {
  authKeyForJoin,
  ensureTailnet,
  JOIN_SCRIPT,
  SETUP_SCRIPT,
  tailnetHostname,
  tailnetServer,
  TAILSCALE_VERSION,
  type Fetch,
} from "./tailnet.js";

const KEY = "tskey-auth-single-use";
const TAILNET = {
  clientId: "client",
  clientSecret: "tskey-client-secret",
  tags: ["tag:bb-sandbox"],
};
const SERVER = tailnetServer("https://bb.example.ts.net");

const report: PluginMachineProviderProgress = { step() {}, log() {} };

interface ExecCall {
  command: readonly string[];
  stdin: string | undefined;
}

function fakeSandbox(
  answer: (call: ExecCall) => ModalSandboxExecResult & { output?: string },
) {
  const calls: ExecCall[] = [];
  const events: string[] = [];
  const sandbox: ModalSandboxHandle = {
    sandboxId: "sb-1",
    async exec(command, options) {
      const call = { command, stdin: options.stdin };
      calls.push(call);
      events.push(command[3] ?? command.join(" "));
      const result = answer(call);
      if (result.output !== undefined) options.onOutput?.(result.output);
      return result;
    },
    async terminate() {
      events.push("terminate");
    },
    async snapshotFilesystem() {
      events.push("snapshot");
      return "im-snapshot";
    },
  };
  return { sandbox, calls, events };
}

const ok = (output = "") => ({ exitCode: 0, stdout: "", stderr: "", output });

describe("tailnetServer", () => {
  it("forwards the URL's host and port", () => {
    expect(tailnetServer("https://bb.tail1.ts.net")).toEqual({
      url: "https://bb.tail1.ts.net/",
      host: "bb.tail1.ts.net",
      port: "443",
    });
    expect(tailnetServer("http://bb.tail1.ts.net:38886/")).toMatchObject({
      port: "38886",
    });
  });

  it("needs a hostname, because the forwarder works through /etc/hosts", () => {
    expect(() => tailnetServer(null)).toThrow(/Server URL/u);
    expect(() => tailnetServer("https://100.64.0.1")).toThrow(/hostname/u);
    expect(() => tailnetServer("http://localhost:38886")).toThrow(/hostname/u);
  });
});

it("derives a valid Tailscale hostname from the machine key", () => {
  expect(tailnetHostname("thr_2nrristtab")).toBe("bb-modal-thr-2nrristtab");
  expect(tailnetHostname("x".repeat(100))).toHaveLength(63);
});

function requestUrl(input: Parameters<Fetch>[0]): string {
  return typeof input === "string"
    ? input
    : input instanceof URL
      ? input.toString()
      : input.url;
}

describe("authKeyForJoin", () => {
  it("asks for a single-use, ephemeral, pre-approved, tagged, short-lived key", async () => {
    const fetchMock = vi.fn<Fetch>(async (url) =>
      requestUrl(url).endsWith("/oauth/token")
        ? Response.json({ access_token: "access" })
        : Response.json({ key: KEY }),
    );
    await expect(authKeyForJoin(TAILNET, { fetch: fetchMock })).resolves.toBe(
      KEY,
    );
    const rawBody = fetchMock.mock.calls[1]![1]!.body;
    expect(typeof rawBody).toBe("string");
    const body: unknown = JSON.parse(
      typeof rawBody === "string" ? rawBody : "",
    );
    expect(body).toMatchObject({
      capabilities: {
        devices: {
          create: {
            reusable: false,
            ephemeral: true,
            preauthorized: true,
            tags: ["tag:bb-sandbox"],
          },
        },
      },
      expirySeconds: 300,
    });
  });

  it("reports a refused client without echoing the secret", async () => {
    const fetchMock = vi.fn<Fetch>(
      async () => new Response("nope", { status: 401 }),
    );
    const error: unknown = await authKeyForJoin(TAILNET, {
      fetch: fetchMock,
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    if (!(error instanceof Error)) throw new Error("Expected Error");
    expect(error.message).toMatch(/HTTP 401/u);
    expect(error.message).not.toContain(TAILNET.clientSecret);
  });
});

describe("ensureTailnet", () => {
  it("does not mint a key when the sandbox is already online", async () => {
    const { sandbox, calls } = fakeSandbox(() => ok("STATE=online\n"));
    const authKey = vi.fn(async () => KEY);
    await ensureTailnet(
      sandbox,
      { authKey, tags: TAILNET.tags, hostname: "bb-modal-x", server: SERVER },
      report,
      new AbortController().signal,
    );
    expect(authKey).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.command.slice(0, 3)).toEqual(["bash", "-c", SETUP_SCRIPT]);
    expect(calls[0]!.command.slice(4)).toEqual([
      "https://bb.example.ts.net/",
      "bb.example.ts.net",
      "443",
    ]);
  });

  it("joins with the key on stdin, never on the command line", async () => {
    const { sandbox, calls } = fakeSandbox((call) =>
      call.command[2] === SETUP_SCRIPT ? ok("STATE=join\n") : ok(),
    );
    await ensureTailnet(
      sandbox,
      {
        authKey: async () => KEY,
        tags: ["tag:a", "tag:b"],
        hostname: "bb-modal-x",
        server: SERVER,
      },
      report,
      new AbortController().signal,
    );
    expect(calls).toHaveLength(2);
    expect(calls[1]!.command.slice(0, 3)).toEqual(["bash", "-c", JOIN_SCRIPT]);
    expect(calls[1]!.command.slice(4)).toEqual([
      "https://bb.example.ts.net/",
      "bb-modal-x",
      "tag:a,tag:b",
    ]);
    expect(calls[1]!.stdin).toBe(`${KEY}\n`);
    expect(calls.flatMap((call) => call.command).join(" ")).not.toContain(KEY);
  });

  it("explains a join that cannot reach the server", async () => {
    const { sandbox } = fakeSandbox((call) =>
      call.command[2] === SETUP_SCRIPT
        ? ok("STATE=join\n")
        : { exitCode: 3, stdout: "", stderr: "" },
    );
    await expect(
      ensureTailnet(
        sandbox,
        {
          authKey: async () => KEY,
          tags: TAILNET.tags,
          hostname: "bb-modal-x",
          server: SERVER,
        },
        report,
        new AbortController().signal,
      ),
    ).rejects.toThrow(/cannot reach the bb server/u);
  });
});

describe("Modal backend with a tailnet", () => {
  function backendWith(tailnet: ResolvedSettings["tailnet"]) {
    const { sandbox, calls, events } = fakeSandbox((call) =>
      call.command[2] === SETUP_SCRIPT ? ok("STATE=join\n") : ok(),
    );
    const client: ModalSandboxClient = {
      accountIdentity: async () => "account",
      ensureModalImage: async () => "im-1",
      close() {},
      observe: async () => ({ running: true, expiresAt: null }),
      create: async () => sandbox,
      deleteSnapshot: async () => {},
      fromId: async () => sandbox,
      fromName: async () => null,
      async *listByKey() {
        yield sandbox;
      },
    };
    const launchOptions: ModalLaunchOptionsStore = {
      get: async () => ({
        presets: [],
        images: [{ name: "Default", source: "image-id", imageId: "im-1" }],
      }),
      set: async (next) => next,
    };
    const fetchMock = vi.fn<Fetch>(async (url) =>
      requestUrl(url).endsWith("/oauth/token")
        ? Response.json({ access_token: "access" })
        : Response.json({ key: KEY }),
    );
    const backend = createModalSandboxBackend({
      clientFactory: () => client,
      currentSettings: async () => ({
        ok: true,
        settings: {
          tokenId: "id",
          tokenSecret: "secret",
          appName: "bb-sandboxes",
          idleMs: null,
          tailnet,
        },
      }),
      launchOptions,
      now: () => 0,
      sleep: async () => {},
      serverUrl: async () => "https://bb.example.ts.net",
      fetch: fetchMock,
    });
    return { backend, calls, events, fetchMock };
  }

  const context = () => ({
    key: "thr_abc",
    attempt: 1,
    inputs: {},
    report,
    signal: new AbortController().signal,
    checkpoint: vi.fn(async () => {}),
  });

  it("joins after the checkpoint and before bb bootstraps", async () => {
    const { backend, calls } = backendWith(TAILNET);
    const created = await backend.create(context());
    expect(created.resource.sandboxId).toBe("sb-1");
    expect(calls.map((call) => call.command[3])).toEqual([
      "bb-tailnet-setup",
      "bb-tailnet-join",
    ]);
    expect(calls[1]!.command).toContain("bb-modal-thr-abc");
  });

  it("leaves the tailnet after the snapshot and before termination", async () => {
    const { backend, events } = backendWith(TAILNET);
    const { resource } = await backend.create(context());
    events.length = 0;
    await backend.suspend({ ...context(), hostId: "host_1", resource });
    expect(events).toEqual(["snapshot", events[1], "terminate"]);
    expect(events[1]).toMatch(/tailscale .*logout/u);
  });

  it("behaves as upstream without a Tailscale client", async () => {
    const { backend, calls, fetchMock } = backendWith(null);
    const { resource } = await backend.create(context());
    await backend.remove({ ...context(), hostId: "host_1", resource });
    expect(calls).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

it("pins the same Tailscale build in the runtime install and the bundled Dockerfile", async () => {
  const { readFile } = await import("node:fs/promises");
  const dockerfile = await readFile(
    new URL("../../Dockerfile", import.meta.url),
    "utf8",
  );
  expect(dockerfile).toContain(`version=${TAILSCALE_VERSION};`);
  for (const sum of SETUP_SCRIPT.match(/sum=([0-9a-f]{64})/gu) ?? [])
    expect(dockerfile).toContain(sum);
  expect(SETUP_SCRIPT.match(/sum=[0-9a-f]{64}/gu)).toHaveLength(2);
});
