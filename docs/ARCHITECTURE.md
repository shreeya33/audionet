# AudioNet Architecture

AudioNet is a layered acoustic networking stack. The guiding rule: **ggwave is a
modem, nothing more.** Every networking concern — addressing, discovery,
reliability, liveness, statistics, observability — lives in AudioNet's own
layers and is tested against a mock physical layer with zero audio involved.

## Layer map

```
┌─────────────────────────────────────────────────────────────┐
│  Presentation      Electron + React dashboard (frontend/)   │
│                    sonar topology · console · packet log    │
├─────────────────────────────────────────────────────────────┤
│  Control plane     FastAPI  (audionet/api)                  │
│                    REST commands · WebSocket event stream   │
├─────────────────────────────────────────────────────────────┤
│  Network layer     AudioNetNode  (audionet/network)         │
│                    discovery · heartbeats · peer registry   │
│                    reliability (ACK/retry) · dedup · stats  │
│                    packet log · event bus                   │
├─────────────────────────────────────────────────────────────┤
│  Protocol layer    Packet model + codec (audionet/protocol) │
│                    7 packet types · compact JSON wire fmt   │
├─────────────────────────────────────────────────────────────┤
│  Adapter layer     AcousticTransport ABC (audionet/transport)│
│         ┌──────────────┬───────────────┬─────────────────┐  │
│         │ GgwaveTransport│ UdpTransport │ MockTransport   │  │
│         │ (production)   │ (2-proc dev) │ (unit tests)    │  │
│         └──────────────┴───────────────┴─────────────────┘  │
├─────────────────────────────────────────────────────────────┤
│  Physical          ggwave ↔ sounddevice ↔ speaker / mic     │
└─────────────────────────────────────────────────────────────┘
```

## Component diagram

```mermaid
graph TD
    subgraph Frontend [Electron desktop app]
        UI[React dashboard]
    end

    subgraph Backend [Python process]
        API[FastAPI server<br/>REST + WebSocket]
        NODE[AudioNetNode<br/>orchestrator]
        REL[ReliabilityManager<br/>ACK / retry / RTT]
        REG[PeerRegistry<br/>ONLINE / STALE / OFFLINE]
        DED[DedupCache]
        STATS[NetworkStats]
        LOG[PacketLog ring buffer]
        BUS[EventBus]
        CODEC[Codec<br/>compact JSON]
        XPORT[AcousticTransport ABC]
    end

    subgraph Physical
        GG[GgwaveTransport]
        UDP[UdpTransport]
        MOCK[MockTransport]
        HW[speaker / microphone]
    end

    UI -- "HTTP commands" --> API
    API -- "WS events" --> UI
    API --> NODE
    NODE --> REL
    NODE --> REG
    NODE --> DED
    NODE --> STATS
    NODE --> LOG
    NODE --> BUS
    BUS --> API
    NODE -- "Packet" --> CODEC
    CODEC -- "bytes ≤140" --> XPORT
    XPORT --- GG
    XPORT --- UDP
    XPORT --- MOCK
    GG --- HW
```

## Module responsibilities

| Module | Responsibility | Key invariant |
|---|---|---|
| `config.py` | Pydantic Settings, `AUDIONET_*` env overrides | All timing/limits configurable |
| `protocol/packets.py` | Typed `Packet` model + builders | Every packet has unique 8-char id |
| `protocol/codec.py` | Compact JSON wire format | Frame ≤ `max_frame_bytes` (140) or `FrameTooLarge` |
| `transport/base.py` | `AcousticTransport` ABC, `TxBusyGuard` | Networking stack never imports ggwave |
| `transport/ggwave_transport.py` | The **only** module touching ggwave/sounddevice | Half-duplex: RX muted during TX |
| `network/registry.py` | Peer lifecycle | Any received packet is proof of life |
| `network/reliability.py` | ACK await, retries w/ backoff | Retries reuse the packet id → receiver dedups |
| `network/dedup.py` | TTL + capacity-bounded seen-set | Duplicates re-ACKed, never re-dispatched |
| `network/node.py` | Orchestrator, TX queue with jitter | Single TX loop → no self-collision |
| `api/server.py` | Control plane | UI never touches the node directly |
| `ai/interfaces.py` | Extension seams for AI policies | Defaults are dumb-but-correct |

## The transport seam

`AcousticTransport` is deliberately tiny:

```python
class AcousticTransport(ABC):
    async def start(self) -> None: ...
    async def stop(self) -> None: ...
    async def send(self, frame: bytes) -> None:   # blocks for airtime
    def on_frame(self, handler) -> None:          # RX callback
    def info(self) -> TransportInfo: ...          # name, max_frame_bytes
```

Anything satisfying this contract is a valid physical layer. The test suite
runs the *entire* networking stack — discovery, reliability under 30% loss,
heartbeat timeouts, dedup — over `MockTransport`, proving the stack has no
hidden dependency on ggwave. Swapping in a chirp-based or FSK modem is a
one-file change.

## Half-duplex and collision handling

Sound is a shared, half-duplex medium. AudioNet handles this at two levels:

1. **Self-interference** — `TxBusyGuard` mutes the decoder while the local
   speaker is playing, and the node drops frames whose `src` equals its own id.
2. **Peer collisions** — every transmission is delayed by a random jitter
   (`tx_jitter_ms`) and followed by a mandatory gap (`tx_gap_ms`), a classic
   ALOHA-style scheme. The `TransmissionScheduler` seam in `audionet/ai`
   exists so a learned collision-avoidance policy can replace uniform jitter.

## AI extension seams (`audionet/ai/interfaces.py`)

| Seam | Today | Future |
|---|---|---|
| `TransmissionScheduler` | uniform random jitter | learned collision avoidance, traffic-aware scheduling |
| `ChannelSelector` | static ggwave protocol 5 | adaptive channel selection from decode-error feedback |
| `LinkQualityEstimator` | RTT EWMA | noise-aware modeling, TX-power/protocol adaptation |

Mesh networking slots in at `AudioNetNode._dispatch`: packets addressed to a
third node can be re-enqueued (TTL-decremented) without touching any layer
below the node.

## Event flow

Everything observable in the UI is an `EventBus` event (`packet_tx`,
`packet_rx`, `peer_state`, `retry`, `delivery_confirmed`, `rtt`, `alert`, …).
The FastAPI WebSocket endpoint is a dumb pump from bus → JSON, which keeps the
API layer stateless and the UI real-time without polling.
