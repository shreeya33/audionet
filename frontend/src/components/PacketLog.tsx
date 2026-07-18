import { useEffect, useMemo, useRef, useState } from "react";
import type { PacketEntry } from "../lib/types";

const TYPES = ["ALL", "HELLO", "HEARTBEAT", "MESSAGE", "ACK", "PING", "PONG", "ALERT"];

const DIR_STYLE: Record<PacketEntry["direction"], { glyph: string; cls: string }> = {
  tx: { glyph: "↑", cls: "text-signal" },
  rx: { glyph: "↓", cls: "text-sonar" },
  drop: { glyph: "✕", cls: "text-dim" },
};

function clock(ts: number): string {
  return new Date(ts * 1000).toLocaleTimeString([], { hour12: false });
}

export default function PacketLog({ packets }: { packets: PacketEntry[] }) {
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [follow, setFollow] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  const visible = useMemo(
    () => (typeFilter === "ALL" ? packets : packets.filter((p) => p.type === typeFilter)),
    [packets, typeFilter],
  );

  useEffect(() => {
    if (follow) bottomRef.current?.scrollIntoView({ block: "end" });
  }, [visible, follow]);

  return (
    <div className="panel flex min-h-0 flex-1 flex-col p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="panel-title">Packet log</span>
        <div className="flex items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by packet type"
            className="rounded border border-line bg-abyss px-1 py-0.5 font-mono text-[10px] text-ink"
          >
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <label className="flex items-center gap-1 font-mono text-[10px] text-dim">
            <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
            follow
          </label>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <table className="w-full border-collapse">
          <thead className="sticky top-0 bg-hull">
            <tr className="text-left font-mono text-[10px] uppercase text-dim">
              <th className="py-1 pr-2">time</th>
              <th className="pr-2">dir</th>
              <th className="pr-2">type</th>
              <th className="pr-2">src → dst</th>
              <th className="pr-2">id</th>
              <th className="pr-2">B</th>
              <th>payload</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => {
              const dir = DIR_STYLE[p.direction];
              return (
                <tr key={`${p.entry_id}-${p.direction}`} className="border-t border-line/40 align-top">
                  <td className="mono-cell py-1 pr-2 text-dim">{clock(p.ts)}</td>
                  <td className={`mono-cell pr-2 ${dir.cls}`}>{dir.glyph}</td>
                  <td className="mono-cell pr-2">{p.type}</td>
                  <td className="mono-cell pr-2 text-dim">
                    {p.src} → {p.dst}
                  </td>
                  <td className="mono-cell pr-2 text-dim">{p.id}</td>
                  <td className="mono-cell pr-2 text-dim">{p.size}</td>
                  <td className="mono-cell max-w-[260px] truncate text-dim">
                    {p.note && <span className="text-danger">[{p.note}] </span>}
                    {p.ref && <span>ref={p.ref} </span>}
                    {p.payload ? JSON.stringify(p.payload) : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {visible.length === 0 && (
          <p className="py-4 text-center text-xs text-dim">Nothing captured yet for this filter.</p>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
