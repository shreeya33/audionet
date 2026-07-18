import type { Peer } from "../lib/types";

const STATE_STYLE: Record<Peer["state"], string> = {
  ONLINE: "text-sonar",
  STALE: "text-signal",
  OFFLINE: "text-dim",
};

function ago(ts: number): string {
  const s = Math.max(0, Math.round(Date.now() / 1000 - ts));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

interface Props {
  peers: Peer[];
  selected: string | null;
  busyPeer: string | null;
  onSelect: (id: string) => void;
  onPing: (id: string) => void;
  onDiscover: () => void;
}

export default function PeerList({ peers, selected, busyPeer, onSelect, onPing, onDiscover }: Props) {
  return (
    <div className="panel flex min-h-0 flex-1 flex-col p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="panel-title">Peers · {peers.length}</span>
        <button
          onClick={onDiscover}
          className="rounded border border-line px-2 py-1 font-mono text-[11px] text-sonar hover:border-sonar"
        >
          Discover
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {peers.length === 0 && (
          <p className="text-xs leading-relaxed text-dim">
            The room is quiet. Discover sends a HELLO over ultrasound; any AudioNet node in
            earshot will answer.
          </p>
        )}
        {peers.map((peer) => (
          <button
            key={peer.node_id}
            onClick={() => onSelect(peer.node_id)}
            className={`w-full rounded border p-2 text-left transition-colors ${
              selected === peer.node_id ? "border-sonar bg-abyss" : "border-line hover:border-dim"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm font-semibold">{peer.node_id}</span>
              <span className={`font-mono text-[10px] uppercase ${STATE_STYLE[peer.state]}`}>
                ● {peer.state}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-dim">
              <span>{peer.name || "unnamed"}</span>
              <span className="font-mono">
                {peer.rtt_ms != null ? `${Math.round(peer.rtt_ms)} ms` : "rtt —"} · {ago(peer.last_seen)}
              </span>
            </div>
            <div className="mt-2 flex gap-2">
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onPing(peer.node_id);
                }}
                onKeyDown={(e) => e.key === "Enter" && (e.stopPropagation(), onPing(peer.node_id))}
                className={`rounded border border-line px-2 py-0.5 font-mono text-[10px] ${
                  busyPeer === peer.node_id ? "text-signal" : "text-ink hover:border-sonar"
                }`}
              >
                {busyPeer === peer.node_id ? "pinging…" : "Ping"}
              </span>
              <span className="px-1 py-0.5 font-mono text-[10px] text-dim">
                rx {peer.packets_rx}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
