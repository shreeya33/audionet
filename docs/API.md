# AudioNet Control-Plane API

Base URL: `http://127.0.0.1:8710` (configurable via `--port` /
`AUDIONET_API_PORT`). The API is the only way the UI — or any other client —
talks to the node. Interactive OpenAPI docs are served at `/docs`.

## REST endpoints

### `GET /api/status`

Full node snapshot.

```json
{
  "node_id": "AAA111",
  "name": "alpha",
  "running": true,
  "transport": { "name": "ggwave", "max_frame_bytes": 140, "details": { "protocol_id": 5 } },
  "peers": [
    {
      "node_id": "BBB222", "name": "bravo", "state": "ONLINE",
      "first_seen": 1752818401.2, "last_seen": 1752818460.9,
      "rtt_ms": 912.4, "packets_rx": 41
    }
  ],
  "stats": { "…": "see /api/stats" },
  "in_flight": 0
}
```

### `GET /api/peers`

Just the peer list (same shape as `status.peers`).

### `GET /api/stats`

```json
{
  "uptime_s": 512.3,
  "tx_packets": 64, "rx_packets": 58,
  "tx_bytes": 5120, "rx_bytes": 4870,
  "tx_by_type": { "HEARTBEAT": 40, "MESSAGE": 9, "ACK": 6, "HELLO": 5, "PING": 4 },
  "rx_by_type": { "HEARTBEAT": 38, "MESSAGE": 7, "ACK": 8, "HELLO": 3, "PONG": 2 },
  "retries": 3, "acks_confirmed": 9, "delivery_failures": 0,
  "delivery_ratio": 1.0,
  "duplicates_dropped": 2, "decode_errors": 5,
  "tx_rate_pps": 0.12, "rx_rate_pps": 0.10
}
```

### `GET /api/packets?limit=200&after=<entry_id>`

Ring-buffer packet log (newest last). `after` enables incremental tailing.

```json
[
  {
    "entry_id": 118, "ts": 1752818460.9, "direction": "rx",
    "type": "MESSAGE", "id": "a1b2c3d4", "src": "BBB222", "dst": "AAA111",
    "seq": 17, "ref": null, "ack_required": true,
    "payload": { "x": "hello over sound" }, "size": 104, "note": ""
  }
]
```

### `POST /api/message`

```json
{ "dst": "BBB222", "text": "lights off in lab 2", "ack_required": true }
```

- `text` ≤ 48 chars (one ultrasonic frame). Overflow → **422**.
- With `ack_required` on a unicast dst, the call blocks until delivery
  resolves and returns a `DeliveryResult`:

```json
{ "packet_id": "a1b2c3d4", "delivered": true, "attempts": 2, "rtt_ms": 1240.5, "acked_by": "BBB222" }
```

- Broadcast (`dst: "*"`) or `ack_required: false` returns immediately:

```json
{ "packet_id": "a1b2c3d4", "queued": true }
```

### `POST /api/ping`

`{ "dst": "BBB222" }` → `DeliveryResult` with measured `rtt_ms` (also folded
into the peer's EWMA).

### `POST /api/alert`

`{ "text": "fire drill", "severity": "critical" }` — severity ∈
`info | warning | critical`. Broadcast, fire-and-forget.

### `POST /api/discover`

Broadcasts an out-of-schedule HELLO. Returns `{ "packet_id": "…" }`.

## WebSocket `/ws`

On connect the server pushes a snapshot, then streams every EventBus event:

```json
{ "kind": "snapshot", "ts": null, "data": { …same as /api/status… } }
{ "kind": "packet_rx", "ts": 1752818460.9, "data": { …PacketEntry… } }
{ "kind": "peer_state", "ts": …, "data": { "node_id": "BBB222", "state": "STALE" } }
{ "kind": "retry", "ts": …, "data": { "packet_id": "a1b2c3d4", "attempt": 2 } }
{ "kind": "delivery_confirmed", "ts": …, "data": { "packet_id": "…", "rtt_ms": 1240.5 } }
{ "kind": "rtt", "ts": …, "data": { "node_id": "BBB222", "rtt_ms": 912.0 } }
{ "kind": "alert", "ts": …, "data": { "src": "BBB222", "text": "fire drill", "severity": "critical" } }
```

Event kinds: `node_started`, `node_stopped`, `packet_tx`, `packet_rx`,
`tx_error`, `decode_error`, `duplicate_dropped`, `peer_hello`, `peer_state`,
`heartbeat`, `message`, `delivery_confirmed`, `delivery_failed`, `retry`,
`rtt`, `alert`.

## Configuration

Every knob is a Pydantic setting overridable via environment (`AUDIONET_*`)
or CLI:

| Setting | Default | Meaning |
|---|---|---|
| `node_id` | random 6-char | node address |
| `transport` | `ggwave` | `ggwave` \| `udp` \| `mock` |
| `ggwave_protocol_id` | 5 | ULTRASOUND_FAST |
| `ggwave_volume` | 35 | TX volume 0–100 |
| `max_frame_bytes` | 140 | hard frame ceiling |
| `tx_gap_ms` / `tx_jitter_ms` | 250 / 400 | ALOHA-style collision avoidance |
| `hello_interval_s` | 45 | re-announce period |
| `heartbeat_interval_s` | 8 | liveness beacon period |
| `peer_stale_after_s` / `peer_offline_after_s` | 20 / 40 | liveness thresholds |
| `ack_timeout_s` / `max_retries` / `retry_backoff` | 6 / 3 / 1.6 | reliability |
| `dedup_window_s` / `dedup_capacity` | 120 / 512 | duplicate suppression |
| `packet_log_size` | 500 | ring buffer length |
| `api_port` | 8710 | control-plane port |
| `udp_port` / `udp_loss` | 52000 / 0.0 | UDP dev transport |
