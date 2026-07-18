import type { Stats } from "../lib/types";

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between border-b border-line/60 py-1.5 last:border-0">
      <span className="text-[11px] text-dim">{label}</span>
      <span className={`font-mono text-[12px] ${tone ?? "text-ink"}`}>{value}</span>
    </div>
  );
}

export default function StatsPanel({ stats, inFlight }: { stats: Stats | null; inFlight: number }) {
  if (!stats) {
    return (
      <div className="panel p-4">
        <div className="panel-title mb-2">Link statistics</div>
        <p className="text-xs text-dim">Waiting for the node…</p>
      </div>
    );
  }
  const ratio = stats.delivery_ratio;
  return (
    <div className="panel p-4">
      <div className="panel-title mb-2">Link statistics</div>
      <Row label="Uptime" value={`${Math.round(stats.uptime_s)} s`} />
      <Row label="Sent / received" value={`${stats.tx_packets} / ${stats.rx_packets} pkts`} />
      <Row label="Airtime volume" value={`${stats.tx_bytes + stats.rx_bytes} B`} />
      <Row
        label="Throughput (60 s)"
        value={`↑${stats.tx_rate_pps.toFixed(2)} ↓${stats.rx_rate_pps.toFixed(2)} pps`}
      />
      <Row
        label="Delivery ratio"
        value={ratio == null ? "—" : `${Math.round(ratio * 100)}%`}
        tone={ratio == null ? undefined : ratio > 0.9 ? "text-sonar" : ratio > 0.6 ? "text-signal" : "text-danger"}
      />
      <Row label="Retries" value={String(stats.retries)} tone={stats.retries ? "text-signal" : undefined} />
      <Row
        label="Failed deliveries"
        value={String(stats.delivery_failures)}
        tone={stats.delivery_failures ? "text-danger" : undefined}
      />
      <Row label="Duplicates dropped" value={String(stats.duplicates_dropped)} />
      <Row label="Undecodable frames" value={String(stats.decode_errors)} />
      <Row label="Awaiting ACK" value={String(inFlight)} tone={inFlight ? "text-signal" : undefined} />
    </div>
  );
}
