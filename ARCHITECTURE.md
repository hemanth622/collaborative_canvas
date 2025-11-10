# ARCHITECTURE

## Data Flow
```
Pointer (client)
  └─ stroke:start ───────► Server (fanout to room) ─────► Other clients show transient stroke
  └─ stroke:points ─────► Server (batch fanout) ────────► Other clients extend transient stroke
  └─ stroke:end + pts ──► Server (commit op) ───────────► Broadcast stroke:commit (authoritative)
                                   │
                                   └─ Append op to log (redo stack cleared)
```

- Two canvases are stacked on the client: `base` for committed strokes, `overlay` for in-progress strokes & cursors.
- The client renders at animation frame cadence (requestAnimationFrame).

## WebSocket Protocol
All payloads are wrapped as `{ type, payload }`.

**Inbound from clients**
- `cursor` `{ x, y }`
- `stroke:start` `{ id, tool, color, width, point }`
- `stroke:points` `{ id, points: [{x,y}, ...] }`
- `stroke:end` `{ id, points: [{x,y}, ...] }` (final simplified points)
- `history:undo` `{}`
- `history:redo` `{}`
- `history:clear` `{}`

**Outbound from server**
- `hello` `{ me, users: [], strokes: [] }` (initial sync upon join)
- `user:join` / `user:leave` / `user:update`
- `cursor` `{ userId, x, y, color }`
- `stroke:start` propagates transients
- `stroke:points` propagates batched points
- `stroke:end` indicates transient stroke ended
- `stroke:commit` `{ stroke }` authoritative finalized stroke
- `history:sync` `{ strokes }` broadcast after undo/redo/clear

## Undo/Redo Strategy (Global)
- Server keeps an **operation log**: array of `{opId, type, stroke, timestamp}`.
- A **global undo** marks the most recent non-tombstoned stroke as `tombstone=true` (soft delete).
- **Redo** reactivates the most recent undone op (LIFO redo stack).
- Clients re-render from the server-provided ordered `strokes` array after each history change.
- Pros: simple, consistent, deterministic; avoids divergence.
- Cons: users cannot “undo only my last stroke” (intentionally global per spec).

## Performance Decisions
- **Client-side prediction**: draw locally as you drag to hide latency.
- **RDP simplification** (`util.js::rdp`) on finalize reduces points sent & stored.
- **Throttled streaming** (`throttle` @16ms) for `stroke:points` limits network spam to ~60 Hz.
- **Two-canvas layering**: overlay prevents overdraw; only committed strokes redraw on each frame.
- **DevicePixelRatio-aware** rendering for crisp lines on HiDPI.
- **Composite operations**: eraser uses `destination-out` for true erasing.

## Conflict Resolution
- Overlapping strokes are expected; Canvas compositing handles visual overlap.
- Eraser uses compositing, so erasing affects previously committed pixels deterministically.
- When multiple users draw simultaneously, each stroke becomes an ordered op; the “later” op visually appears above earlier ones.
- In-progress conflicts are temporary and corrected when `stroke:commit` arrives (authoritative state).

## Scaling Notes
- Horizontal sharding by room.
- Periodic **snapshots** (PNG or vector JSON) + incremental ops reduce full replay cost.
- Persist ops in a DB with append-only model; compact via RDP & segmentation (polyline chunks).
- Socket.IO rooms map 1:1 with logical rooms; sticky sessions required behind a load balancer.
- Cursor updates can be rate-limited or dropped under load; strokes are prioritized.
