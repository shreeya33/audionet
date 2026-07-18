# AudioNet 🔊

**An AI-ready ultrasonic networking layer.** Two macOS laptops in the same
room discover each other, monitor each other's liveness, and exchange reliable
control messages using **only speakers and microphones** — no Wi-Fi, no
Bluetooth.

AudioNet is *not* a data-over-sound wrapper. [ggwave](https://github.com/ggerganov/ggwave)
is used strictly as a modem (bytes → ultrasound → bytes). Everything above the
physical layer — addressing, discovery, heartbeats, ACK/retry reliability,
deduplication, statistics, packet logging, the control-plane API, and the
desktop dashboard — is AudioNet's own networking stack, and it runs unchanged
over three interchangeable transports (ggwave, UDP, in-memory mock).

```
React/Electron dashboard ── HTTP/WS ── FastAPI ── AudioNetNode ── codec ── AcousticTransport ── ggwave ── 🔊 ~18 kHz 🎤
```

- **Architecture & diagrams:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- **Protocol spec & sequence diagrams:** [`docs/PROTOCOL.md`](docs/PROTOCOL.md)
- **API reference:** [`docs/API.md`](docs/API.md)

## Features

- **Automatic discovery** — HELLO broadcast + directed reply; passive
  discovery from overheard traffic.
- **Liveness** — heartbeat beacons drive ONLINE → STALE → OFFLINE transitions
  with configurable thresholds; any packet is proof of life.
- **Reliable messaging** — ACKs, exponential-backoff retries that reuse the
  packet id, duplicate suppression with idempotent re-ACK.
- **RTT probing** — PING/PONG with per-peer EWMA link quality.
- **Room-wide alerts** — severity-tagged broadcast notifications.
- **Full observability** — live packet log, TX/RX statistics, delivery ratio,
  event stream over WebSocket.
- **Sonar dashboard** — peers plotted at a radius proportional to RTT, with
  heartbeat pulses and a rotating sweep.
- **Collision avoidance** — half-duplex TX guard, ALOHA-style jitter + gap.
- **7 packet types** in ≤140-byte frames: HELLO, HEARTBEAT, MESSAGE, ACK,
  PING, PONG, ALERT.

## Repository layout

```
backend/
  audionet/
    protocol/     Packet model + compact JSON codec
    transport/    AcousticTransport ABC + ggwave / UDP / mock adapters
    network/      node orchestrator, registry, reliability, dedup, stats, log, events
    api/          FastAPI REST + WebSocket control plane
    ai/           extension seams for AI policies (scheduler, channel, link quality)
    config.py     Pydantic settings (AUDIONET_* env)
    main.py       CLI entry point
  tests/          27 tests: codec, registry, reliability, e2e over mock bus, API
frontend/
  src/            React + TypeScript + Tailwind dashboard
  electron/       Electron shell (main + preload)
docs/             ARCHITECTURE.md · PROTOCOL.md · API.md
scripts/          convenience launchers
```

## Quick start (two macOS laptops)

### 1. Backend

```bash
# PortAudio is required by sounddevice
brew install portaudio

cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[audio,dev]"
```

Run a node on **each** laptop (grant microphone permission when prompted):

```bash
# Laptop 1
python -m audionet.main --name alpha

# Laptop 2
python -m audionet.main --name bravo
```

Set volume to ~60–80%, keep laptops within a few meters, and within seconds
each node's peer list shows the other as **ONLINE**. The ~18 kHz carrier is
inaudible to most adults; pets may disagree.

### 2. Desktop app

```bash
cd frontend
npm install
npm run dev            # Vite dev server for the dashboard
npm run electron:dev   # or: full Electron shell against the dev server
```

The dashboard connects to `http://127.0.0.1:8710` (override with
`VITE_AUDIONET_API`). Production build: `npm run build && npx electron .`
The Electron shell can also spawn the backend itself:
`AUDIONET_SPAWN_BACKEND=1 npx electron .`

### Send a message from the CLI

```bash
curl -X POST localhost:8710/api/message \
  -H 'content-type: application/json' \
  -d '{"dst":"BBB222","text":"hello over sound","ack_required":true}'
# → {"packet_id":"…","delivered":true,"attempts":1,"rtt_ms":2140.2,"acked_by":"BBB222"}
```

## Development without audio

The whole stack runs over UDP broadcast — same code paths, no speakers:

```bash
cd backend
PYTHONPATH=. python -m audionet.main --name alpha --transport udp --port 8710 &
PYTHONPATH=. python -m audionet.main --name bravo --transport udp --port 8711 &
# optional: --udp-loss 0.3 to exercise the retry machinery
```

Or use `scripts/dev-two-nodes.sh`.

## Tests

```bash
cd backend
python -m pytest -q        # 27 passed
```

The suite drives the full stack over `MockTransport`, including a lossy-channel
test (30% frame loss) that proves message delivery through the retry machinery,
heartbeat-timeout state transitions, duplicate re-ACKing, and the complete REST
surface via httpx.

## Configuration

All timing and limits are Pydantic settings, overridable via `AUDIONET_*`
environment variables or CLI flags — see the table in
[`docs/API.md`](docs/API.md#configuration). Example:

```bash
AUDIONET_HEARTBEAT_INTERVAL_S=5 AUDIONET_GGWAVE_VOLUME=50 \
  python -m audionet.main --name alpha
```

## AI roadmap

The stack ships with explicit seams in
[`backend/audionet/ai/interfaces.py`](backend/audionet/ai/interfaces.py) so
intelligence can be added without touching the networking core:

| Capability | Seam | Approach |
|---|---|---|
| Adaptive channel selection | `ChannelSelector` | switch ggwave protocol/frequency band from decode-error + noise feedback |
| Collision avoidance | `TransmissionScheduler` | replace uniform ALOHA jitter with a learned, traffic-aware policy |
| Intelligent packet scheduling | `TransmissionScheduler` | priority + deadline-aware queueing of the TX queue |
| Noise-aware TX optimization | `LinkQualityEstimator` | model ambient noise, adapt volume/protocol per peer |
| Mesh networking | `AudioNetNode._dispatch` | TTL'd store-and-forward relay of packets addressed to third nodes |

## License

MIT.
