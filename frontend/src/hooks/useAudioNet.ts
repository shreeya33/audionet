import { useCallback, useEffect, useRef, useState } from "react";
import { api, WS_URL } from "../lib/api";
import type { AlertItem, NetEvent, NodeStatus, PacketEntry, Peer } from "../lib/types";

const MAX_LOG = 400;
const MAX_ALERTS = 30;

export type LinkState = "connecting" | "listening" | "offline";

export interface AudioNetState {
  link: LinkState;
  status: NodeStatus | null;
  peers: Peer[];
  packets: PacketEntry[];
  alerts: AlertItem[];
  lastHeartbeatFrom: Record<string, number>; // node_id -> ts (drives sonar pulses)
}

export function useAudioNet() {
  const [state, setState] = useState<AudioNetState>({
    link: "connecting",
    status: null,
    peers: [],
    packets: [],
    alerts: [],
    lastHeartbeatFrom: {},
  });
  const wsRef = useRef<WebSocket | null>(null);
  const retryRef = useRef<number>(0);

  const refreshStatus = useCallback(async () => {
    try {
      const status = await api.status();
      setState((s) => ({ ...s, status, peers: status.peers, link: "listening" }));
    } catch {
      setState((s) => ({ ...s, link: "offline" }));
    }
  }, []);

  useEffect(() => {
    let closed = false;

    const connect = () => {
      if (closed) return;
      setState((s) => ({ ...s, link: "connecting" }));
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = async () => {
        retryRef.current = 0;
        await refreshStatus();
        try {
          const packets = await api.packets(200);
          setState((s) => ({ ...s, packets }));
        } catch {
          /* log backfill is best-effort */
        }
      };

      ws.onmessage = (msg) => {
        const event = JSON.parse(msg.data) as NetEvent;
        handleEvent(event);
      };

      ws.onclose = () => {
        if (closed) return;
        setState((s) => ({ ...s, link: "offline" }));
        const delay = Math.min(8000, 500 * 2 ** retryRef.current++);
        setTimeout(connect, delay);
      };
      ws.onerror = () => ws.close();
    };

    const handleEvent = (event: NetEvent) => {
      setState((s) => {
        const next = { ...s };
        switch (event.kind) {
          case "snapshot":
          case "node_started": {
            void refreshStatus();
            break;
          }
          case "packet_tx":
          case "packet_rx": {
            const entry = event.data as unknown as PacketEntry;
            entry.direction = event.kind === "packet_tx" ? "tx" : "rx";
            next.packets = [...s.packets.slice(-(MAX_LOG - 1)), entry];
            if (entry.direction === "rx" && entry.type === "HEARTBEAT") {
              next.lastHeartbeatFrom = { ...s.lastHeartbeatFrom, [entry.src]: Date.now() };
            }
            break;
          }
          case "peer_state":
          case "peer_hello":
          case "rtt":
          case "delivery_confirmed":
          case "delivery_failed":
          case "retry":
          case "duplicate_dropped": {
            void refreshStatus();
            break;
          }
          case "alert": {
            const a = event.data as { src: string; text: string; severity: AlertItem["severity"] };
            next.alerts = [
              { ts: (event.ts ?? Date.now() / 1000) * 1000, ...a },
              ...s.alerts.slice(0, MAX_ALERTS - 1),
            ];
            break;
          }
        }
        return next;
      });
    };

    connect();
    const poll = setInterval(refreshStatus, 5000); // stats keep ticking between events
    return () => {
      closed = true;
      clearInterval(poll);
      wsRef.current?.close();
    };
  }, [refreshStatus]);

  return { ...state, refreshStatus };
}
