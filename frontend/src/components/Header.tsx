import type { NodeStatus } from "../lib/types";
import type { LinkState } from "../hooks/useAudioNet";

const LINK_LABEL: Record<LinkState, string> = {
  connecting: "linking…",
  listening: "listening",
  offline: "backend offline",
};

const LINK_COLOR: Record<LinkState, string> = {
  connecting: "bg-signal",
  listening: "bg-sonar",
  offline: "bg-danger",
};

export default function Header({
  status,
  link,
}: {
  status: NodeStatus | null;
  link: LinkState;
}) {
  return (
    <header className="flex items-center justify-between border-b border-line px-6 py-4">
      <div className="flex items-baseline gap-4">
        <h1 className="font-display text-xl tracking-tight text-ink">
          Audio<span className="text-sonar">Net</span>
        </h1>
        <span className="font-mono text-xs text-dim">
          ultrasonic networking layer
        </span>
      </div>

      <div className="flex items-center gap-6 font-mono text-xs">
        {status && (
          <>
            <div className="flex items-center gap-2">
              <span className="text-dim">node</span>
              <span className="rounded bg-hull px-2 py-1 text-signal">
                {status.node_id}
              </span>
              <span className="text-ink">{status.name}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-dim">phy</span>
              <span className="rounded bg-hull px-2 py-1 text-sonar">
                {status.transport.name}
              </span>
            </div>
          </>
        )}
        <div className="flex items-center gap-2">
          <span
            className={`inline-block h-2 w-2 rounded-full ${LINK_COLOR[link]} ${
              link === "listening" ? "animate-pulse" : ""
            }`}
            aria-hidden
          />
          <span className="text-dim">{LINK_LABEL[link]}</span>
        </div>
      </div>
    </header>
  );
}
