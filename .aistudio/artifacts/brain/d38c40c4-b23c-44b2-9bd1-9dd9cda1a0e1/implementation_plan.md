# Reverting to Original Single-Query OpenObserve Logic

Completely restore the original stable OpenObserve query logic by disabling the time-splitting/chunking mechanism to guarantee complete reliability when searching for more than 10-20 devices.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> To ensure complete query reliability and eliminate "No logs fetched" issues during multi-device searches, we are executing your confirmed decision:

- **Confirmed Decision**: **Restore the original single-query OpenObserve logic** and disable time-splitting/chunking.
- **Why this works**: Disabling the time-splitting/chunking ensures that the system makes exactly one direct query to OpenObserve with the full `start_time` and `end_time`. This avoids hitting the server with a multiplier of parallel HTTP requests and completely bypasses any chunk stitching/merging overhead.

---

## 1. Technical Solution Concept

We will modify the `executeOpenObserveQueryWithTimeChunking` helper in `server.ts` to skip the time-splitting/chunking loop entirely and directly return the result of a single query window fetch:

```typescript
  // Revert to old single-query logic as requested to guarantee reliability for multiple devices
  const hits = await fetchChunk(startTimeUs, endTimeUs);
  return { hits, tookMs: 0 };
```

This keeps the rest of the endpoints fully backward-compatible while restoring the stable, original database querying baseline.

---

## 2. Implementation Execution Steps

### Step 1: Disable Chunking inside `executeOpenObserveQueryWithTimeChunking`
- Update `executeOpenObserveQueryWithTimeChunking` in `server.ts` to execute `fetchChunk` directly for any input duration, bypassing the chunk-splitting loop completely.

### Step 2: Verification & Testing
- Compile the applet to confirm build status.
- Lint the applet codebase for TypeScript and syntax verification.
- Restart the development server to fully reload the original code configuration.

### Step 3: Record Reversion Decision
- Log the single-query reversion in `DECISION_LOG.md` to maintain a consistent decision history.
