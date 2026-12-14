import type { WebSocket } from "ws";
import { randomUUID } from "node:crypto";
import type { WsEnvelope } from "./channels.js";

class RealtimeHub {
  private readonly clients = new Map<WebSocket, { id: string; color: string }>();
  private readonly cursorColors = ["#facc15", "#3b82f6", "#22c55e"];

  add(client: WebSocket): { id: string; color: string } {
    const identity = {
      id: randomUUID(),
      color: this.cursorColors[this.clients.size % this.cursorColors.length]!,
    };
    this.clients.set(client, identity);
    return identity;
  }

  remove(client: WebSocket): { id: string; color: string } | null {
    const identity = this.clients.get(client) ?? null;
    this.clients.delete(client);
    return identity;
  }

  broadcast(envelope: WsEnvelope): void {
    const message = JSON.stringify(envelope);
    for (const client of this.clients.keys()) {
      if (client.readyState !== client.OPEN) {
        this.remove(client);
        continue;
      }
      client.send(message, () => undefined);
    }
  }

  broadcastExcept(sender: WebSocket, envelope: WsEnvelope): void {
    const message = JSON.stringify(envelope);
    for (const client of this.clients.keys()) {
      if (client === sender || client.readyState !== client.OPEN) continue;
      client.send(message, () => undefined);
    }
  }

  get size(): number {
    return this.clients.size;
  }
}

export const realtimeHub = new RealtimeHub();
