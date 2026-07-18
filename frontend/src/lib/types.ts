export type PeerState = "ONLINE" | "STALE" | "OFFLINE";

export interface Peer {
  node_id: string;
  name: string;
  state: PeerState;
  first_seen: number;
  last_seen: number;
  rtt_ms: number | null;
  packets_rx: number;
}

export interface Stats {
  uptime_s: number;
  tx_packets: number;
  rx_packets: number;
  tx_bytes: number;
  rx_bytes: number;
  tx_by_type: Record<string, number>;
  rx_by_type: Record<string, number>;
  retries: number;
  acks_confirmed: number;
  delivery_failures: number;
  delivery_ratio: number | null;
  duplicates_dropped: number;
  decode_errors: number;
  tx_rate_pps: number;
  rx_rate_pps: number;
}

export interface NodeStatus {
  node_id: string;
  name: string;
  running: boolean;
  transport: { name: string; max_frame_bytes: number; details?: Record<string, unknown> };
  peers: Peer[];
  stats: Stats;
  in_flight: number;
}

export interface PacketEntry {
  entry_id: number;
  ts: number;
  direction: "tx" | "rx" | "drop";
  type: string;
  id: string;
  src: string;
  dst: string;
  seq: number;
  ref: string | null;
  ack_required: boolean;
  payload: Record<string, unknown> | null;
  size: number;
  note: string;
}

export interface DeliveryResult {
  packet_id: string;
  delivered: boolean;
  attempts: number;
  rtt_ms: number | null;
  acked_by: string | null;
}

export interface NetEvent {
  kind: string;
  ts: number | null;
  data: Record<string, unknown>;
}

export interface AlertItem {
  ts: number;
  src: string;
  text: string;
  severity: "info" | "warning" | "critical";
}
