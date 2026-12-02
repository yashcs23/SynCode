import { WebSocket } from "ws";
import * as Y from "yjs";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { STARTER_CODE } from "./judge0.js";
import { SUPPORTED_LANGUAGES, SupportedLanguage } from "./types.js";

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const MESSAGE_QUERY_AWARENESS = 3;

interface RoomDoc {
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  conns: Set<WebSocket>;
}

// Active room Yjs documents
const rooms = new Map<string, RoomDoc>();

function attachDocListeners(room: RoomDoc) {
  room.doc.on("update", (update: Uint8Array, origin: unknown) => {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    const message = encoding.toUint8Array(encoder);

    room.conns.forEach((client) => {
      if (client !== origin && client.readyState === WebSocket.OPEN) {
        send(client, message);
      }
    });
  });

  room.awareness.on(
    "update",
    (
      { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown,
    ) => {
      const changedClients = added.concat(updated, removed);
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
      encoding.writeVarUint8Array(
        encoder,
        awarenessProtocol.encodeAwarenessUpdate(room.awareness, changedClients),
      );
      const message = encoding.toUint8Array(encoder);

      room.conns.forEach((client) => {
        if (client !== origin && client.readyState === WebSocket.OPEN) {
          send(client, message);
        }
      });
    },
  );
}

export function getOrCreateRoomDoc(
  roomId: string,
  defaultLanguage: SupportedLanguage = "javascript",
): RoomDoc {
  void defaultLanguage;
  let room = rooms.get(roomId);
  if (!room) {
    const doc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(doc);

    for (const lang of SUPPORTED_LANGUAGES) {
      const ytext = doc.getText(`monaco:${lang}`);
      if (ytext.length === 0) {
        ytext.insert(0, STARTER_CODE[lang]);
      }
    }

    room = {
      doc,
      awareness,
      conns: new Set<WebSocket>(),
    };

    attachDocListeners(room);
    rooms.set(roomId, room);
  }
  return room;
}

export function getRoomDoc(roomId: string): RoomDoc | undefined {
  return rooms.get(roomId);
}

function send(conn: WebSocket, message: Uint8Array) {
  if (conn.readyState === WebSocket.OPEN) {
    conn.send(message, (err) => {
      if (err) {
        console.error("Yjs send error:", err);
      }
    });
  }
}

export function handleYjsConnection(ws: WebSocket, roomId: string) {
  const room = getOrCreateRoomDoc(roomId);
  room.conns.add(ws);

  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  syncProtocol.writeSyncStep1(encoder, room.doc);
  send(ws, encoding.toUint8Array(encoder));

  const awarenessStates = room.awareness.getStates();
  if (awarenessStates.size > 0) {
    const awarenessEncoder = encoding.createEncoder();
    encoding.writeVarUint(awarenessEncoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      awarenessEncoder,
      awarenessProtocol.encodeAwarenessUpdate(
        room.awareness,
        Array.from(awarenessStates.keys()),
      ),
    );
    send(ws, encoding.toUint8Array(awarenessEncoder));
  }

  ws.on("message", (data: ArrayBuffer | Buffer) => {
    try {
      const uint8Array = new Uint8Array(data as ArrayBuffer);
      const decoder = decoding.createDecoder(uint8Array);
      const messageType = decoding.readVarUint(decoder);

      switch (messageType) {
        case MESSAGE_SYNC: {
          const replyEncoder = encoding.createEncoder();
          encoding.writeVarUint(replyEncoder, MESSAGE_SYNC);
          syncProtocol.readSyncMessage(decoder, replyEncoder, room.doc, ws);
          if (encoding.length(replyEncoder) > 1) {
            send(ws, encoding.toUint8Array(replyEncoder));
          }
          break;
        }
        case MESSAGE_AWARENESS: {
          awarenessProtocol.applyAwarenessUpdate(
            room.awareness,
            decoding.readVarUint8Array(decoder),
            ws,
          );
          break;
        }
        case MESSAGE_QUERY_AWARENESS: {
          const queryEncoder = encoding.createEncoder();
          encoding.writeVarUint(queryEncoder, MESSAGE_AWARENESS);
          encoding.writeVarUint8Array(
            queryEncoder,
            awarenessProtocol.encodeAwarenessUpdate(
              room.awareness,
              Array.from(room.awareness.getStates().keys()),
            ),
          );
          send(ws, encoding.toUint8Array(queryEncoder));
          break;
        }
        default:
          break;
      }
    } catch (err) {
      console.error("Error handling Yjs message in room", roomId, err);
    }
  });

  ws.on("close", () => {
    room.conns.delete(ws);
    const controlledIds: number[] = [];
    room.awareness.getStates().forEach((state, clientID) => {
      if ((state as { ws?: unknown })?.ws === ws) {
        controlledIds.push(clientID);
      }
    });
    if (controlledIds.length > 0) {
      awarenessProtocol.removeAwarenessStates(
        room.awareness,
        controlledIds,
        null,
      );
    }
  });

  ws.on("error", (err) => {
    console.error(`WebSocket error in room ${roomId}:`, err);
    room.conns.delete(ws);
  });
}