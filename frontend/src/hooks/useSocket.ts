import { useEffect, useRef, useState, useCallback } from "react";
import { io, Socket } from "socket.io-client";
import { getSocketOrigin } from "../lib/config.js";
import type {
  Participant,
  ChatMessage,
  SupportedLanguage,
} from "../types.js";

interface UseSocketReturn {
  isConnected: boolean;
  currentUser: Participant | null;
  participants: Participant[];
  chatMessages: ChatMessage[];
  language: SupportedLanguage;
  joinRoom: (
    roomId: string,
    username: string,
    color: string,
    defaultLanguage?: SupportedLanguage,
  ) => void;
  leaveRoom: () => void;
  sendMessage: (text: string) => void;
  changeLanguage: (lang: SupportedLanguage) => void;
  currentRoomId: string | null;
  errorMessage: string | null;
}

export function useSocket(): UseSocketReturn {
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<Participant | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [language, setLanguage] = useState<SupportedLanguage>("javascript");
  const [currentRoomId, setCurrentRoomId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const socket = io(getSocketOrigin(), {
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setIsConnected(true);
      setErrorMessage(null);
    });

    socket.on("disconnect", () => {
      setIsConnected(false);
      setCurrentRoomId(null);
      setCurrentUser(null);
      setParticipants([]);
    });

    socket.on("connect_error", (err) => {
      console.warn("Socket connection error:", err.message);
    });

    socket.on(
      "room_init",
      (data: {
        roomId: string;
        language: SupportedLanguage;
        participants: Participant[];
        chatHistory: ChatMessage[];
        currentUser: Participant;
      }) => {
        setCurrentRoomId(data.roomId);
        setLanguage(data.language);
        setParticipants(data.participants);
        setChatMessages(data.chatHistory);
        setCurrentUser(data.currentUser);
      },
    );

    socket.on(
      "user_joined",
      (data: {
        participant: Participant;
        participants: Participant[];
        systemMessage: ChatMessage;
      }) => {
        setParticipants(data.participants);
        setChatMessages((prev) => [...prev, data.systemMessage]);
      },
    );

    socket.on(
      "user_left",
      (data: {
        userId: string;
        participants: Participant[];
        systemMessage: ChatMessage;
      }) => {
        setParticipants(data.participants);
        setChatMessages((prev) => [...prev, data.systemMessage]);
      },
    );

    socket.on("new_message", (msg: ChatMessage) => {
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    });

    socket.on(
      "language_changed",
      (data: {
        language: SupportedLanguage;
        systemMessage: ChatMessage;
      }) => {
        setLanguage(data.language);
        setChatMessages((prev) => [...prev, data.systemMessage]);
      },
    );

    socket.on("error_message", (data: { message: string }) => {
      setErrorMessage(data.message);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const joinRoom = useCallback(
    (
      roomId: string,
      username: string,
      color: string,
      defaultLanguage?: SupportedLanguage,
    ) => {
      if (!socketRef.current) return;
      socketRef.current.emit("join_room", {
        roomId,
        username,
        color,
        defaultLanguage,
      });
    },
    [],
  );

  const leaveRoom = useCallback(() => {
    if (!socketRef.current || !currentRoomId) return;
    socketRef.current.emit("leave_room", { roomId: currentRoomId });
    setCurrentRoomId(null);
    setCurrentUser(null);
    setParticipants([]);
    setChatMessages([]);
  }, [currentRoomId]);

  const sendMessage = useCallback(
    (text: string) => {
      if (!socketRef.current || !currentRoomId || !text.trim()) return;
      socketRef.current.emit("send_message", {
        roomId: currentRoomId,
        text: text.trim(),
      });
    },
    [currentRoomId],
  );

  const changeLanguage = useCallback(
    (lang: SupportedLanguage) => {
      if (!socketRef.current || !currentRoomId) return;
      socketRef.current.emit("change_language", {
        roomId: currentRoomId,
        language: lang,
      });
    },
    [currentRoomId],
  );

  return {
    isConnected,
    currentUser,
    participants,
    chatMessages,
    language,
    joinRoom,
    leaveRoom,
    sendMessage,
    changeLanguage,
    currentRoomId,
    errorMessage,
  };
}