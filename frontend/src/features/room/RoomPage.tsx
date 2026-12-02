import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { editor as MonacoEditorType } from "monaco-editor";
import { BottomPanel } from "../../components/BottomPanel";
import { SessionLoading } from "../../components/auth/SessionLoading";
import { CodeEditor } from "../../components/CodeEditor";
import { Header } from "../../components/Header";
import { RightSidebar } from "../../components/RightSidebar";
import { RunnerSettingsModal } from "../../components/RunnerSettingsModal";
import { ToastContainer, type ToastItem } from "../../components/ui/Toast";
import { useSocket } from "../../hooks/useSocket";
import { useYjsMonaco } from "../../hooks/useYjsMonaco";
import { api } from "../../lib/api";
import { executeJavaScriptInSandbox } from "../../lib/jsSandbox";
import { useAuth } from "../../providers/useAuth";
import type { RunCodeResponse, SupportedLanguage } from "../../types";

const CURSOR_COLORS = [
  "#c7f36b",
  "#9dc2ff",
  "#e6bd70",
  "#d3a6ff",
  "#8fd7a6",
  "#ef8f8f",
  "#67e8f9",
  "#f97316",
];

export function RoomPage() {
  const { roomId: rawRoomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const { status, user } = useAuth();
  const roomId = rawRoomId?.trim().toLowerCase() ?? "";
  const [roomTitle, setRoomTitle] = useState("");
  const [editor, setEditor] =
    useState<MonacoEditorType.IStandaloneCodeEditor | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [bottomPanelExpanded, setBottomPanelExpanded] = useState(true);
  const [stdin, setStdin] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunCodeResponse | null>(null);
  const [runnerModalOpen, setRunnerModalOpen] = useState(false);
  const [customRunnerUrl, setCustomRunnerUrl] = useState(
    () => localStorage.getItem("coderroom_runner_url") ?? "",
  );
  const [customApiKey, setCustomApiKey] = useState("");
  const [cursorColor] = useState(
    () =>
      localStorage.getItem("syncode_cursor_color") ??
      CURSOR_COLORS[Math.floor(Math.random() * CURSOR_COLORS.length)]!,
  );
  const leavingRef = useRef(false);
  const lastJoinAttemptRef = useRef("");

  const {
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
    isConnected,
  } = useSocket();
  const { isSynced, getDoc } = useYjsMonaco({
    roomId: currentRoomId,
    editor,
    currentUser,
    language,
  });

  const addToast = useCallback(
    (message: string, type: ToastItem["type"] = "info") => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((current) => [...current, { id, message, type }]);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  useEffect(() => {
    if (!roomId) {
      navigate("/dashboard", { replace: true });
    }
  }, [roomId, navigate]);

  useEffect(() => {
    if (!roomId) return;
    let active = true;
    api
      .getRoom(roomId)
      .then((room) => {
        if (active) setRoomTitle(room.title);
      })
      .catch((error: unknown) => {
        if (active) {
          addToast(
            error instanceof Error ? error.message : "Unable to load room.",
            "error",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [roomId, addToast]);

  useEffect(() => {
    if (errorMessage) addToast(errorMessage, "error");
  }, [errorMessage, addToast]);

  useEffect(() => {
    if (
      leavingRef.current ||
      !roomId ||
      !user ||
      !isConnected ||
      (lastJoinAttemptRef.current === `${roomId}:${user.id}` &&
        currentRoomId === roomId)
    ) {
      return;
    }

    lastJoinAttemptRef.current = `${roomId}:${user.id}`;
    joinRoom(roomId, user.displayName, cursorColor);
  }, [roomId, user, isConnected, currentRoomId, cursorColor, joinRoom]);

  async function handleRunCode() {
    if (!editor) return;
    const sourceCode = editor.getValue();
    if (!sourceCode.trim()) {
      addToast("Cannot run empty code.", "error");
      return;
    }

    setIsRunning(true);
    setBottomPanelExpanded(true);
    try {
      let result = await api.runCode({
        sourceCode,
        language,
        stdin,
        customRunnerUrl: customRunnerUrl.trim() || undefined,
        customApiKey: customApiKey.trim() || undefined,
      });

      if (
        !result.success &&
        result.allowClientFallback &&
        language === "javascript" &&
        !customRunnerUrl.trim()
      ) {
        result = await executeJavaScriptInSandbox(sourceCode, stdin);
      }

      setRunResult(result);
      addToast(
        result.success
          ? `Execution finished: ${result.status.description}`
          : `Execution: ${result.status.description}`,
        result.success ? "success" : "error",
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Code execution failed.";
      setRunResult({
        success: false,
        status: { id: -1, description: "Request failed" },
        error: message,
      });
      addToast(message, "error");
    } finally {
      setIsRunning(false);
    }
  }

  async function handleResetCode() {
    const doc = getDoc();
    if (!doc) return;
    try {
      const { starterCode } = await api.getStarter(language);
      const text = doc.getText(`monaco:${language}`);
      doc.transact(() => {
        text.delete(0, text.length);
        text.insert(0, starterCode);
      });
      addToast(`Reset code to ${language.toUpperCase()} starter`);
    } catch (error) {
      addToast(
        error instanceof Error ? error.message : "Unable to reset the code.",
        "error",
      );
    }
  }

  async function copyText(text: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(text);
      addToast(successMessage, "success");
    } catch {
      addToast("Clipboard access is unavailable in this browser.", "error");
    }
  }

  function handleLeaveRoom() {
    leavingRef.current = true;
    leaveRoom();
    setEditor(null);
    setRunResult(null);
    navigate("/dashboard");
  }

  function handleLanguageChange(nextLanguage: SupportedLanguage) {
    changeLanguage(nextLanguage);
  }

  if (status === "loading") {
    return <SessionLoading />;
  }

  return (
    <div className="room-shell">
      <Header
        roomId={currentRoomId || roomId}
        roomTitle={roomTitle}
        language={language}
        onLanguageChange={handleLanguageChange}
        participants={participants}
        currentUser={currentUser}
        onRunCode={() => void handleRunCode()}
        isRunning={isRunning}
        onResetCode={() => void handleResetCode()}
        onLeaveRoom={handleLeaveRoom}
        onCopyRoomId={() => void copyText(roomId, `Room ID "${roomId}" copied`)}
        onShareLink={() =>
          void copyText(
            `${window.location.origin}/room/${roomId}`,
            "Invite link copied to clipboard",
          )
        }
        isSynced={isSynced}
        onOpenRunnerSettings={() => setRunnerModalOpen(true)}
        isCustomVm={Boolean(customRunnerUrl)}
      />

      <div className="room-workspace">
        <div className="room-main-column">
          <CodeEditor
            roomId={currentRoomId || roomId}
            language={language}
            onMount={(instance) => setEditor(instance)}
            onRunCode={() => void handleRunCode()}
          />
          <BottomPanel
            runResult={runResult}
            isRunning={isRunning}
            stdin={stdin}
            onStdinChange={setStdin}
            onClearOutput={() => setRunResult(null)}
            isExpanded={bottomPanelExpanded}
            onToggleExpand={() => setBottomPanelExpanded((expanded) => !expanded)}
            onOpenRunnerSettings={() => setRunnerModalOpen(true)}
          />
        </div>
        <RightSidebar
          participants={participants}
          currentUser={currentUser}
          chatMessages={chatMessages}
          onSendMessage={sendMessage}
          isOpen={sidebarOpen}
          onToggle={() => setSidebarOpen((open) => !open)}
        />
      </div>

      <RunnerSettingsModal
        isOpen={runnerModalOpen}
        onClose={() => setRunnerModalOpen(false)}
        runnerUrl={customRunnerUrl}
        runnerKey={customApiKey}
        onSave={(url, key) => {
          setCustomRunnerUrl(url);
          setCustomApiKey(key);
          localStorage.setItem("coderroom_runner_url", url);
        }}
      />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
