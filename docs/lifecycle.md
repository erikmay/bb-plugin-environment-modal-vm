# Lifecycle

## Idle pause and the 24-hour limit

The idle pause defaults to 15 minutes (`idleMinutes`; 0 turns it off) and
applies to existing machines without a reload. Compute lifetime is fixed at
Modal's 24-hour sandbox maximum. Open terminals prevent idle pause. There is no
automatic retention removal.

## Pause and resume

Manual and idle pauses snapshot the filesystem before terminating compute. Core
blocks new work, interrupts turns and closes terminals; the plugin stops the
daemon, saves the filesystem and durably records the snapshot before
termination. With Tailscale configured, the sandbox runs `tailscale logout`
after a successful snapshot and before it is terminated. Core defers pause
while persisted state ties a live thread launch or provisioning environment to
the machine, or while project checkout setup is pending; the next scheduled
sweep retries. Resume preserves host identity without rerunning setup.
Interrupted turns are not replayed.

There is no pre-expiry scheduler. A sandbox that stays active for its full
24-hour lifetime stops without a guaranteed final snapshot. Changes since the
last successful pause may be lost. Pause before the timeout to save work.
Failed saves retain compute while it still exists. Missing compute never
silently becomes an empty checkout or an older snapshot. A checkpoint from an
interrupted planned suspension remains recoverable.

## Inspect and remove

Use `bb machine list --json` for core state and
`bb modal machine inspect HOST_ID --json` for Modal diagnostics (vendor state,
expiry and the saved image). The plugin RPC `machine.inspect` returns the same
result.

Remove explicitly with `bb machine remove MACHINE --yes`. A sandbox created
with a thread retires when its last thread is archived. Account identity
remains pinned; restore the original account before lifecycle operations.
Removal deletes private snapshots and compute, retaining the shared standard
image. Removing lost compute can remain blocked on core checkout cleanup.

## Allocation tracking

Allocation reconciliation removes tracking for sandboxes that Modal confirms are
missing, including `SandboxWait` gRPC `NOT_FOUND` responses. Other failures
retain the allocation and persist exponential retry delays from one minute to
one hour per allocation, so plugin reloads do not restart rapid retries.
Successful reconciliation resets the delay; other allocations continue to
reconcile.
