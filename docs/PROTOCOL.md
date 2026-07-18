# AudioNet Protocol Specification (v1)

## Design constraints

Ultrasonic audio is a brutal medium: ggwave's fast ultrasound profile carries
roughly **8–16 bytes/second of effective payload**, frames longer than ~140
bytes take many seconds of airtime, and the channel is half-duplex and lossy.
The protocol therefore optimizes for *tiny frames* and *tolerance of loss*,
not throughput.

- Max frame: **140 bytes** (`max_frame_bytes`)
- App-level MTU for MESSAGE text: **48 ASCII chars** (measured overhead: 87 B)
- All state machines assume packets can vanish; nothing blocks forever.

## Packet types

| Type | Wire code | Direction | ACKed | Purpose |
|---|---|---|---|---|
| `HELLO` | `HLO` | broadcast + directed reply | no | discovery / (re)announce |
| `HEARTBEAT` | `HBT` | broadcast | no | liveness beacon |
| `MESSAGE` | `MSG` | unicast or broadcast | if `ack_required` and unicast | user payload |
| `ACK` | `ACK` | unicast | no | confirms a `ref` packet id |
| `PING` | `PIN` | unicast | via PONG | RTT probe |
| `PONG` | `PON` | unicast | no | PING reply, echoes payload |
| `ALERT` | `ALR` | broadcast | no | room-wide notification w/ severity |

## Wire format

Compact JSON with single-character keys — human-debuggable but frugal:

| Key | Field | Notes |
|---|---|---|
| `v` | version | protocol version, currently `1` |
| `t` | type | 3-letter code from table above |
| `i` | id | 8-char random id, dedup + ACK key |
| `s` | src | 6-char node id |
| `d` | dst | node id or `*` (broadcast); omitted when `*` |
| `q` | seq | per-node monotonically increasing |
| `k` | ack_required | omitted when false |
| `r` | ref | id being ACKed/PONGed; omitted when null |
| `p` | payload | type-specific object; omitted when empty |

Example — a reliable message (87 B overhead + text):

```json
{"v":1,"t":"MSG","i":"a1b2c3d4","s":"AAA111","d":"BBB222","q":17,"k":true,"p":{"x":"lights off in lab 2"}}
```

Encoding a packet that would exceed 140 bytes raises `FrameTooLarge` **before**
any audio is produced; the API surfaces this as HTTP 422.

## Sequence diagrams

### Discovery

```mermaid
sequenceDiagram
    participant A as Node A
    participant B as Node B
    Note over A: boots / user clicks Discover
    A->>B: HELLO (broadcast, name=alpha)
    Note over B: registry: A → ONLINE
    B->>A: HELLO (directed reply, name=bravo)
    Note over A: registry: B → ONLINE<br/>reply rate-limited to hello_interval/2
```

### Reliable message with retry

```mermaid
sequenceDiagram
    participant A as Node A
    participant B as Node B
    A->>B: MSG id=X (attempt 1)
    Note over B: frame lost in noise ✗
    Note over A: ack_timeout_s elapses
    A->>B: MSG id=X (attempt 2, same id, backoff ×1.6)
    B-->>B: dedup: X unseen → dispatch
    B->>A: ACK ref=X
    Note over A: DeliveryResult{delivered, attempts=2, rtt}
    A->>B: MSG id=X (stray late retry)
    B-->>B: dedup: X seen → drop, re-ACK
    B->>A: ACK ref=X (idempotent)
```

### Ping / Pong RTT

```mermaid
sequenceDiagram
    participant A as Node A
    participant B as Node B
    A->>B: PING id=P payload={n:nonce}
    B->>A: PONG ref=P (echoes nonce)
    Note over A: rtt = now - t(PING)<br/>registry EWMA: 0.6·old + 0.4·new
```

### Heartbeat lifecycle

```mermaid
sequenceDiagram
    participant B as Node B
    participant A as Node A (registry)
    loop every heartbeat_interval_s (8s)
        B->>A: HEARTBEAT
        Note over A: B.last_seen = now → ONLINE
    end
    Note over B: B walks out of the room
    Note over A: peer_stale_after_s (20s) → B: STALE
    Note over A: peer_offline_after_s (40s) → B: OFFLINE
    B->>A: any packet later
    Note over A: B resurrects → ONLINE
```

**Any** received packet counts as proof of life — heartbeats are a floor, not
the only signal. Overheard traffic addressed to other nodes also refreshes the
registry (passive discovery).

## Reliability rules

1. Retries **reuse the original packet id** so receivers can deduplicate.
2. Backoff: `ack_timeout_s · retry_backoff^attempt` (defaults 6 s, ×1.6).
3. After `max_retries` (3) unACKed attempts → `delivery_failed` event, the
   `DeliveryResult` future resolves with `delivered=false`.
4. Duplicates of an `ack_required` packet are dropped from dispatch but
   **re-ACKed**, because the original ACK may have been the frame that died.
5. Broadcast messages are never ACKed (an ACK storm on a half-duplex acoustic
   channel would be self-inflicted denial of service).

## Dedup

`DedupCache` remembers packet ids for `dedup_window_s` (120 s) with a hard
capacity of `dedup_capacity` (512), evicting oldest-first. The window is
deliberately much longer than the worst-case retry schedule.
