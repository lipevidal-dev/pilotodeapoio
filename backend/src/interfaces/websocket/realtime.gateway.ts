import websocket from "@fastify/websocket";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { RawData } from "ws";
import { authUseCase } from "../../application/use-cases/auth.use-case.js";
import { realtimeHub } from "../../infrastructure/websocket/realtime-hub.js";
import type { WsEnvelope } from "../../infrastructure/websocket/channels.js";

interface CursorMovePayload {
  type: "cursor.move";
  employeeId: string;
  day: number;
  year: number;
  month: number;
}

function parseCursorMove(raw: RawData): CursorMovePayload | null {
  try {
    const text = Array.isArray(raw)
      ? Buffer.concat(raw).toString()
      : raw instanceof ArrayBuffer
        ? Buffer.from(new Uint8Array(raw)).toString()
        : raw.toString();
    const payload = JSON.parse(text) as Partial<CursorMovePayload>;
    const day = payload.day;
    const year = payload.year;
    const month = payload.month;
    if (
      payload.type !== "cursor.move" ||
      typeof payload.employeeId !== "string" ||
      typeof day !== "number" || !Number.isInteger(day) || day < 1 || day > 31 ||
      typeof year !== "number" || !Number.isInteger(year) ||
      typeof month !== "number" || !Number.isInteger(month) ||
      month < 1 || month > 12
    ) return null;
    return payload as CursorMovePayload;
  } catch {
    return null;
  }
}

function tokenFromWebSocketProtocol(request: FastifyRequest): string | null {
  const raw = request.headers["sec-websocket-protocol"];
  const values = (Array.isArray(raw) ? raw.join(",") : raw ?? "")
    .split(",")
    .map((item) => item.trim());
  const marker = values.indexOf("escala-auth");
  return marker >= 0 ? values[marker + 1] ?? null : null;
}

export async function registerRealtimeGateway(app: FastifyInstance): Promise<void> {
  if (process.env.WS_ENABLED === "false") return;

  await app.register(websocket);
  app.get("/ws/admin", { websocket: true }, async (socket, request) => {
    const token = tokenFromWebSocketProtocol(request);
    try {
      await authUseCase.me(token ?? "");
    } catch {
      socket.close(1008, "Não autorizado");
      return;
    }

    const identity = realtimeHub.add(socket);
    const connected: WsEnvelope<{ clients: number; cursorId: string; cursorColor: string }> = {
      type: "system.connected",
      payload: { clients: realtimeHub.size, cursorId: identity.id, cursorColor: identity.color },
      timestamp: new Date().toISOString(),
    };
    socket.send(JSON.stringify(connected));
    socket.on("message", (raw) => {
      const cursor = parseCursorMove(raw);
      if (!cursor) return;
      const event: WsEnvelope<Omit<CursorMovePayload, "type"> & { id: string; color: string }> = {
        type: "cursor.moved",
        payload: { ...cursor, id: identity.id, color: identity.color },
        timestamp: new Date().toISOString(),
      };
      realtimeHub.broadcastExcept(socket, event);
    });
    socket.once("close", () => {
      const disconnected = realtimeHub.remove(socket);
      if (!disconnected) return;
      realtimeHub.broadcast({
        type: "cursor.cleared",
        payload: { id: disconnected.id },
        timestamp: new Date().toISOString(),
      });
    });
    socket.once("error", () => realtimeHub.remove(socket));
  });

  app.addHook("onResponse", (request, reply, done) => {
    const path = request.url.split("?")[0] ?? request.url;
    const isMutation = !["GET", "HEAD", "OPTIONS"].includes(request.method);
    if (isMutation && reply.statusCode < 400 && !path.startsWith("/auth/")) {
      const event: WsEnvelope<{ path: string; method: string }> = {
        type: "data.changed",
        payload: { path, method: request.method },
        timestamp: new Date().toISOString(),
      };
      realtimeHub.broadcast(event);
    }
    done();
  });
}
