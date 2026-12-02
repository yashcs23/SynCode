import { type Server as HttpServer } from "http";
import { Server as IOServer, Socket } from "socket.io";
import { isOriginAllowed } from "../cors.js";
import {
  SupportedLanguage,
  Participant,
  ChatMessage,
  RoomState,
  ActivityEvent,
} from "./types.js";
import { getOrCreateRoomDoc } from "./yjsServer.js";

const USER_COLORS = [
  "#c7f36b", // syncode lime
  "#9dc2ff", // syncode code-blue
  "#e6bd70", // syncode warning/amber
  "#d3a6ff", // syncode code-purple
  "#8fd7a6", // syncode success
  "#ef8f8f", // syncode rose
  "#67e8f9", // cyan
  "#f97316", // orange
];

// Active room states in memory
const roomStates = new Map<string, RoomState>();
const activityLog: ActivityEvent[] = [];

export function recordActivity(roomId: string, actor: string, action: string) {
  const event: ActivityEvent = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    roomId,
    actor,
    action,
    timestamp: Date.now(),
  };
  activityLog.unshift(event);
  if (activityLog.length > 50) {
    activityLog.length = 50;
  }
}

export function getRecentActivity(): ActivityEvent[] {
  return activityLog.slice(0, 20);
}

export function getOrCreateRoomState(
  roomId: string,
  defaultLanguage: SupportedLanguage = "javascript",
  title?: string,
  ownerName?: string,
): RoomState {
  let state = roomStates.get(roomId);
  if (!state) {
    state = {
      roomId,
      title: title?.trim() || `Room ${roomId}`,
      ownerName: ownerName?.trim() || "Workspace",
      language: defaultLanguage,
      participants: [],
      chatHistory: [],
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
    };
    roomStates.set(roomId, state);
    getOrCreateRoomDoc(roomId, defaultLanguage);
  } else {
    if (title?.trim() && state.title === `Room ${roomId}`) {
      state.title = title.trim();
    }
    state.lastActiveAt = Date.now();
  }

  return state;
}

export function listActiveRooms() {
  return Array.from(roomStates.values())
    .sort((a, b) => b.lastActiveAt - a.lastActiveAt)
    .map((room) => ({
      roomId: room.roomId,
      title: room.title,
      ownerName: room.ownerName,
      language: room.language,
      participantCount: room.participants.length,
      createdAt: room.createdAt,
      lastActiveAt: room.lastActiveAt,
    }));
}

export function setupSocketHandlers(httpServer: HttpServer) {
  const io = new IOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error("Request origin is not allowed."));
        }
      },
      credentials: true,
      methods: ["GET", "POST"],
    },
    transports: ["websocket", "polling"],
  });

  io.on("connection", (socket: Socket) => {
    let currentRoomId: string | null = null;
    let currentUser: Participant | null = null;

    socket.on("join_room", (payload: {
      roomId: string;
      username?: string;
      color?: string;
      defaultLanguage?: SupportedLanguage;
    }) => {
      const rawRoomId = payload.roomId?.trim();
      if (!rawRoomId || rawRoomId.length > 64) {
        socket.emit("error_message", { message: "Invalid room ID." });
        return;
      }

      const roomId = rawRoomId.toLowerCase();
      const username = (
        payload.username?.trim() || `Coder ${Math.floor(100 + Math.random() * 900)}`
      ).slice(0, 30);
      const color =
        payload.color || USER_COLORS[Math.floor(Math.random() * USER_COLORS.length)];

      if (currentRoomId && currentRoomId !== roomId) {
        handleLeave(socket, currentRoomId);
      }

      currentRoomId = roomId;
      const roomState = getOrCreateRoomState(
        roomId,
        payload.defaultLanguage || "javascript",
      );
      roomState.lastActiveAt = Date.now();

      currentUser = {
        id: socket.id,
        username,
        color,
        joinedAt: Date.now(),
      };

      roomState.participants = roomState.participants.filter((p) => p.id !== socket.id);
      roomState.participants.push(currentUser);

      socket.join(`room:${roomId}`);

      const systemMsg: ChatMessage = {
        id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: "System",
        senderId: "system",
        color: "#858b7f",
        text: `${username} joined the room`,
        timestamp: Date.now(),
        isSystem: true,
      };
      roomState.chatHistory.push(systemMsg);
      if (roomState.chatHistory.length > 200) {
        roomState.chatHistory.shift();
      }

      recordActivity(roomId, username, `Joined room ${roomId}`);

      socket.emit("room_init", {
        roomId: roomState.roomId,
        title: roomState.title,
        language: roomState.language,
        participants: roomState.participants,
        chatHistory: roomState.chatHistory,
        currentUser,
      });

      socket.to(`room:${roomId}`).emit("user_joined", {
        participant: currentUser,
        participants: roomState.participants,
        systemMessage: systemMsg,
      });
    });

    socket.on("send_message", (payload: { roomId: string; text: string }) => {
      const roomId = payload.roomId?.trim().toLowerCase();
      const text = payload.text?.trim();

      if (!roomId || !text || text.length > 1000) return;
      if (currentRoomId !== roomId || !currentUser) {
        socket.emit("error_message", { message: "You must join the room before sending messages." });
        return;
      }

      const roomState = roomStates.get(roomId);
      if (!roomState) return;
      roomState.lastActiveAt = Date.now();

      const chatMsg: ChatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: currentUser.username,
        senderId: currentUser.id,
        color: currentUser.color,
        text,
        timestamp: Date.now(),
      };

      roomState.chatHistory.push(chatMsg);
      if (roomState.chatHistory.length > 200) {
        roomState.chatHistory.shift();
      }

      io.to(`room:${roomId}`).emit("new_message", chatMsg);
    });

    socket.on("change_language", (payload: { roomId: string; language: SupportedLanguage }) => {
      const roomId = payload.roomId?.trim().toLowerCase();
      const language = payload.language;

      const validLanguages: SupportedLanguage[] = ["javascript", "python", "cpp", "java"];
      if (!roomId || !validLanguages.includes(language)) return;
      if (currentRoomId !== roomId || !currentUser) return;

      const roomState = roomStates.get(roomId);
      if (!roomState) return;

      roomState.language = language;
      roomState.lastActiveAt = Date.now();

      const systemMsg: ChatMessage = {
        id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: "System",
        senderId: "system",
        color: "#858b7f",
        text: `${currentUser.username} changed room language to ${language.toUpperCase()}`,
        timestamp: Date.now(),
        isSystem: true,
      };

      roomState.chatHistory.push(systemMsg);
      if (roomState.chatHistory.length > 200) {
        roomState.chatHistory.shift();
      }

      recordActivity(roomId, currentUser.username, `Switched ${roomId} to ${language.toUpperCase()}`);

      io.to(`room:${roomId}`).emit("language_changed", {
        language,
        systemMessage: systemMsg,
      });
    });

    const handleLeave = (leavingSocket: Socket, roomId: string) => {
      leavingSocket.leave(`room:${roomId}`);
      const roomState = roomStates.get(roomId);
      if (!roomState) return;

      const leavingUser = roomState.participants.find((p) => p.id === leavingSocket.id);
      roomState.participants = roomState.participants.filter((p) => p.id !== leavingSocket.id);

      if (leavingUser) {
        const systemMsg: ChatMessage = {
          id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sender: "System",
          senderId: "system",
          color: "#858b7f",
          text: `${leavingUser.username} left the room`,
          timestamp: Date.now(),
          isSystem: true,
        };
        roomState.chatHistory.push(systemMsg);
        if (roomState.chatHistory.length > 200) {
          roomState.chatHistory.shift();
        }

        io.to(`room:${roomId}`).emit("user_left", {
          userId: leavingSocket.id,
          participants: roomState.participants,
          systemMessage: systemMsg,
        });
      }
    };

    socket.on("leave_room", (payload: { roomId: string }) => {
      const roomId = payload?.roomId?.trim().toLowerCase();
      if (roomId) {
        handleLeave(socket, roomId);
        if (currentRoomId === roomId) {
          currentRoomId = null;
        }
      }
    });

    socket.on("disconnect", () => {
      if (currentRoomId) {
        handleLeave(socket, currentRoomId);
        currentRoomId = null;
      }
    });
  });
}