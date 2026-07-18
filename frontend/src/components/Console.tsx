import { useState } from "react";
import type { AlertItem, DeliveryResult, Peer } from "../lib/types";

const MTU_CHARS = 48;

const SEVERITY_COLOR: Record<AlertItem["severity"], string> = {
  info: "text-sonar",
  warning: "text-signal",
  critical: "text-danger",
};

interface SendOutcome {
  kind: "ok" | "fail" | "error";
  text: string;
}

export default function Console({
  peers,
  alerts,
  onSendMessage,
  onSendAlert,
}: {
  peers: Peer[];
  alerts: AlertItem[];
  onSendMessage: (dst: string, text: string, ack: boolean) => Promise<DeliveryResult>;
  onSendAlert: (text: string, severity: AlertItem["severity"]) => Promise<void>;
}) {
  const [dst, setDst] = useState<string>("*");
  const [text, setText] = useState("");
  const [ack, setAck] = useState(true);
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<SendOutcome | null>(null);

  const [alertText, setAlertText] = useState("");
  const [severity, setSeverity] = useState<AlertItem["severity"]>("warning");
  const [alertBusy, setAlertBusy] = useState(false);

  const broadcast = dst === "*";
  const effectiveAck = ack && !broadcast;

  const sendMessage = async () => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setOutcome(null);
    try {
      const res = await onSendMessage(dst, trimmed, effectiveAck);
      if (!effectiveAck) {
        setOutcome({ kind: "ok", text: "transmitted (fire-and-forget)" });
      } else if (res.delivered) {
        setOutcome({
          kind: "ok",
          text: `delivered · ${res.attempts} tx · ${
            res.rtt_ms != null ? Math.round(res.rtt_ms) + " ms" : "rtt n/a"
          } · acked by ${res.acked_by ?? "?"}`,
        });
      } else {
        setOutcome({
          kind: "fail",
          text: `no ACK after ${res.attempts} attempts — peer out of range?`,
        });
      }
      setText("");
    } catch (e) {
      setOutcome({ kind: "error", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSending(false);
    }
  };

  const sendAlert = async () => {
    const trimmed = alertText.trim();
    if (!trimmed || alertBusy) return;
    setAlertBusy(true);
    try {
      await onSendAlert(trimmed, severity);
      setAlertText("");
    } finally {
      setAlertBusy(false);
    }
  };

  return (
    <section className="panel flex flex-col gap-4" aria-label="Console">
      <h2 className="panel-title">console</h2>

      {/* Message composer */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <label className="font-mono text-xs text-dim" htmlFor="dst">
            to
          </label>
          <select
            id="dst"
            value={dst}
            onChange={(e) => setDst(e.target.value)}
            className="rounded border border-line bg-hull px-2 py-1 font-mono text-xs text-ink focus:outline-none"
          >
            <option value="*">* broadcast</option>
            {peers.map((p) => (
              <option key={p.node_id} value={p.node_id}>
                {p.node_id} · {p.name || "unnamed"}
              </option>
            ))}
          </select>

          <label
            className={`ml-auto flex items-center gap-1.5 font-mono text-xs ${
              broadcast ? "text-line" : "text-dim"
            }`}
            title={broadcast ? "broadcast messages are never ACKed" : "require acknowledgement"}
          >
            <input
              type="checkbox"
              checked={effectiveAck}
              disabled={broadcast}
              onChange={(e) => setAck(e.target.checked)}
              className="accent-[#5EE1D4]"
            />
            require ACK
          </label>
        </div>

        <div className="flex items-center gap-2">
          <input
            value={text}
            maxLength={MTU_CHARS}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
            placeholder="message — one ultrasonic frame"
            className="min-w-0 flex-1 rounded border border-line bg-hull px-3 py-2 font-mono text-sm text-ink placeholder:text-dim/50 focus:border-sonar focus:outline-none"
          />
          <span
            className={`font-mono text-[10px] tabular-nums ${
              text.length >= MTU_CHARS ? "text-danger" : "text-dim"
            }`}
          >
            {text.length}/{MTU_CHARS}
          </span>
          <button
            onClick={sendMessage}
            disabled={sending || !text.trim()}
            className="rounded bg-signal/15 px-4 py-2 font-mono text-xs text-signal transition-colors hover:bg-signal/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {sending ? "on air…" : "transmit"}
          </button>
        </div>

        {outcome && (
          <p
            role="status"
            className={`font-mono text-xs ${
              outcome.kind === "ok"
                ? "text-sonar"
                : outcome.kind === "fail"
                  ? "text-signal"
                  : "text-danger"
            }`}
          >
            {outcome.text}
          </p>
        )}
      </div>

      <div className="border-t border-line" />

      {/* Alert composer */}
      <div className="flex items-center gap-2">
        <select
          value={severity}
          onChange={(e) => setSeverity(e.target.value as AlertItem["severity"])}
          className="rounded border border-line bg-hull px-2 py-1 font-mono text-xs text-ink focus:outline-none"
          aria-label="alert severity"
        >
          <option value="info">info</option>
          <option value="warning">warning</option>
          <option value="critical">critical</option>
        </select>
        <input
          value={alertText}
          maxLength={40}
          onChange={(e) => setAlertText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && sendAlert()}
          placeholder="broadcast an alert to every node in the room"
          className="min-w-0 flex-1 rounded border border-line bg-hull px-3 py-1.5 font-mono text-xs text-ink placeholder:text-dim/50 focus:border-danger focus:outline-none"
        />
        <button
          onClick={sendAlert}
          disabled={alertBusy || !alertText.trim()}
          className="rounded bg-danger/15 px-3 py-1.5 font-mono text-xs text-danger transition-colors hover:bg-danger/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {alertBusy ? "…" : "alert"}
        </button>
      </div>

      {/* Alerts feed */}
      <div className="flex max-h-32 flex-col gap-1 overflow-y-auto" aria-live="polite">
        {alerts.length === 0 ? (
          <p className="font-mono text-[11px] text-dim/60">no alerts received</p>
        ) : (
          alerts.map((a, i) => (
            <div key={`${a.ts}-${i}`} className="flex items-baseline gap-2 font-mono text-[11px]">
              <span className="text-dim">
                {new Date(a.ts * 1000).toLocaleTimeString([], { hour12: false })}
              </span>
              <span className={SEVERITY_COLOR[a.severity]}>{a.severity.toUpperCase()}</span>
              <span className="text-dim">{a.src}</span>
              <span className="text-ink">{a.text}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
