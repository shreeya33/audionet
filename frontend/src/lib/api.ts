import type { DeliveryResult, NodeStatus, PacketEntry } from "./types";

export const API_BASE =
  (import.meta.env.VITE_AUDIONET_API as string | undefined) ?? "http://127.0.0.1:8710";

export const WS_URL = API_BASE.replace(/^http/, "ws") + "/ws";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "content-type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText}: ${detail}`);
  }
  return (await res.json()) as T;
}

export const api = {
  status: () => req<NodeStatus>("/api/status"),
  packets: (limit = 200) => req<PacketEntry[]>(`/api/packets?limit=${limit}`),
  sendMessage: (dst: string, text: string, ackRequired = true) =>
    req<DeliveryResult>("/api/message", {
      method: "POST",
      body: JSON.stringify({ dst, text, ack_required: ackRequired }),
    }),
  ping: (dst: string) =>
    req<DeliveryResult>("/api/ping", { method: "POST", body: JSON.stringify({ dst }) }),
  alert: (text: string, severity: string) =>
    req<{ packet_id: string }>("/api/alert", {
      method: "POST",
      body: JSON.stringify({ text, severity }),
    }),
  discover: () => req<{ packet_id: string }>("/api/discover", { method: "POST" }),
};
