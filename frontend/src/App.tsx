import { useCallback, useState } from "react";
import Console from "./components/Console";
import Header from "./components/Header";
import PacketLog from "./components/PacketLog";
import PeerList from "./components/PeerList";
import Sonar from "./components/Sonar";
import StatsPanel from "./components/StatsPanel";
import { useAudioNet } from "./hooks/useAudioNet";
import { api } from "./lib/api";
import type { AlertItem } from "./lib/types";

export default function App() {
  const { link, status, peers, packets, alerts, lastHeartbeatFrom, refreshStatus } =
    useAudioNet();

  const [selected, setSelected] = useState<string | null>(null);
  const [busyPeer, setBusyPeer] = useState<string | null>(null);

  const handlePing = useCallback(
    async (nodeId: string) => {
      setBusyPeer(nodeId);
      try {
        await api.ping(nodeId);
        await refreshStatus();
      } catch {
        /* surfaced through stats/packet log */
      } finally {
        setBusyPeer(null);
      }
    },
    [refreshStatus],
  );

  const handleDiscover = useCallback(async () => {
    try {
      await api.discover();
    } catch {
      /* backend offline — link indicator already shows it */
    }
  }, []);

  const handleSendMessage = useCallback(
    (dst: string, text: string, ack: boolean) => api.sendMessage(dst, text, ack),
    [],
  );

  const handleSendAlert = useCallback(
    async (text: string, severity: AlertItem["severity"]) => {
      await api.alert(text, severity);
    },
    [],
  );

  return (
    <div className="flex h-screen flex-col bg-abyss text-ink">
      <Header status={status} link={link} />

      <main className="grid min-h-0 flex-1 grid-cols-12 gap-4 p-4">
        {/* Row 1 */}
        <div className="col-span-5 min-h-0">
          <Sonar
            selfId={status?.node_id ?? "——"}
            selfName={status?.name ?? ""}
            peers={peers}
            lastHeartbeatFrom={lastHeartbeatFrom}
            onSelectPeer={setSelected}
          />
        </div>
        <div className="col-span-4 min-h-0">
          <PeerList
            peers={peers}
            selected={selected}
            busyPeer={busyPeer}
            onSelect={setSelected}
            onPing={handlePing}
            onDiscover={handleDiscover}
          />
        </div>
        <div className="col-span-3 min-h-0">
          <StatsPanel stats={status?.stats ?? null} inFlight={status?.in_flight ?? 0} />
        </div>

        {/* Row 2 */}
        <div className="col-span-7 min-h-0">
          <PacketLog packets={packets} />
        </div>
        <div className="col-span-5 min-h-0">
          <Console
            peers={peers}
            alerts={alerts}
            onSendMessage={handleSendMessage}
            onSendAlert={handleSendAlert}
          />
        </div>
      </main>
    </div>
  );
}
