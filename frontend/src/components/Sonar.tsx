import { useEffect, useMemo, useState } from "react";
import type { Peer } from "../lib/types";

const SIZE = 320;
const C = SIZE / 2;
const R_MIN = 56; // radius for rtt <= 200 ms
const R_MAX = 138; // radius for rtt >= 3000 ms (or unknown)

function radiusFor(rtt: number | null): number {
  if (rtt == null) return R_MAX - 10;
  const t = Math.min(1, Math.max(0, (rtt - 200) / 2800));
  return R_MIN + t * (R_MAX - R_MIN);
}

/** Stable angle per node id so blips don't jump between renders. */
function angleFor(nodeId: string, index: number, total: number): number {
  let hash = 0;
  for (const ch of nodeId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const base = (index / Math.max(1, total)) * 2 * Math.PI;
  return base + ((hash % 100) / 100) * ((2 * Math.PI) / Math.max(2, total * 2)) - Math.PI / 2;
}

const STATE_COLOR: Record<Peer["state"], string> = {
  ONLINE: "#5EE1D4",
  STALE: "#F5B85C",
  OFFLINE: "#4A5872",
};

interface Props {
  selfId: string;
  selfName: string;
  peers: Peer[];
  lastHeartbeatFrom: Record<string, number>;
  onSelectPeer: (nodeId: string) => void;
}

export default function Sonar({ selfId, selfName, peers, lastHeartbeatFrom, onSelectPeer }: Props) {
  // Re-render shortly after each heartbeat so pulse rings retire cleanly.
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 1500);
    return () => clearInterval(t);
  }, []);

  const blips = useMemo(
    () =>
      peers.map((peer, i) => {
        const angle = angleFor(peer.node_id, i, peers.length);
        const r = radiusFor(peer.rtt_ms);
        return { peer, x: C + r * Math.cos(angle), y: C + r * Math.sin(angle) };
      }),
    [peers],
  );

  const now = Date.now();

  return (
    <div className="panel flex flex-col items-center p-4">
      <div className="panel-title mb-1 self-start">Sonar · range = round-trip time</div>
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="w-full max-w-[340px]"
        role="img"
        aria-label={`Sonar topology: ${peers.length} peer(s) around node ${selfId}`}
      >
        {/* range rings */}
        {[R_MIN, (R_MIN + R_MAX) / 2, R_MAX].map((r) => (
          <circle key={r} cx={C} cy={C} r={r} fill="none" stroke="#26324A" strokeWidth={1} />
        ))}
        <line x1={C} y1={C - R_MAX} x2={C} y2={C + R_MAX} stroke="#1B2436" strokeWidth={1} />
        <line x1={C - R_MAX} y1={C} x2={C + R_MAX} y2={C} stroke="#1B2436" strokeWidth={1} />

        {/* rotating sweep */}
        <g className="sonar-sweep">
          <path
            d={`M ${C} ${C} L ${C + R_MAX} ${C} A ${R_MAX} ${R_MAX} 0 0 0 ${
              C + R_MAX * Math.cos(-0.5)
            } ${C + R_MAX * Math.sin(-0.5)} Z`}
            fill="url(#sweepGradient)"
            opacity={0.25}
          />
        </g>
        <defs>
          <radialGradient id="sweepGradient">
            <stop offset="55%" stopColor="#5EE1D4" stopOpacity="0" />
            <stop offset="100%" stopColor="#5EE1D4" stopOpacity="0.8" />
          </radialGradient>
        </defs>

        {/* range labels */}
        <text x={C + 4} y={C - R_MIN - 4} fill="#4A5872" fontSize={8} fontFamily="JetBrains Mono">
          fast
        </text>
        <text x={C + 4} y={C - R_MAX + 12} fill="#4A5872" fontSize={8} fontFamily="JetBrains Mono">
          slow / unknown
        </text>

        {/* peers */}
        {blips.map(({ peer, x, y }) => {
          const pulsing = now - (lastHeartbeatFrom[peer.node_id] ?? 0) < 1400;
          const color = STATE_COLOR[peer.state];
          return (
            <g
              key={peer.node_id}
              className="cursor-pointer"
              onClick={() => onSelectPeer(peer.node_id)}
              tabIndex={0}
              role="button"
              aria-label={`Peer ${peer.node_id}, ${peer.state.toLowerCase()}`}
              onKeyDown={(e) => e.key === "Enter" && onSelectPeer(peer.node_id)}
            >
              {pulsing && (
                <circle className="pulse-ring" cx={x} cy={y} r={6} fill="none" stroke={color} strokeWidth={1.5} />
              )}
              <circle cx={x} cy={y} r={5} fill={color} opacity={peer.state === "OFFLINE" ? 0.5 : 1} />
              <text x={x} y={y - 10} textAnchor="middle" fill="#E8EDF6" fontSize={9} fontFamily="JetBrains Mono">
                {peer.node_id}
              </text>
              <text x={x} y={y + 17} textAnchor="middle" fill="#8C9AB5" fontSize={8} fontFamily="JetBrains Mono">
                {peer.rtt_ms != null ? `${Math.round(peer.rtt_ms)} ms` : "— ms"}
              </text>
            </g>
          );
        })}

        {/* self */}
        <circle cx={C} cy={C} r={8} fill="#F5B85C" />
        <circle cx={C} cy={C} r={12} fill="none" stroke="#F5B85C" strokeWidth={1} opacity={0.4} />
        <text x={C} y={C + 24} textAnchor="middle" fill="#E8EDF6" fontSize={9} fontFamily="JetBrains Mono">
          {selfId} · {selfName}
        </text>
      </svg>
      {peers.length === 0 && (
        <p className="mt-1 text-center text-xs text-dim">
          No peers heard yet. Start AudioNet on a nearby laptop, or press Discover.
        </p>
      )}
    </div>
  );
}
