import React, { useState } from "react";
import {
  Play,
  Share2,
  Copy,
  Check,
  ChevronDown,
  RotateCcw,
  LogOut,
  Loader2,
  Server,
} from "lucide-react";
import { Brand } from "./shared/Brand.js";
import { ThemeToggle } from "./ui/ThemeToggle.js";
import { Button } from "./ui/Button.js";
import type {
  SupportedLanguage,
  Participant,
  LanguageOption,
} from "../types.js";
import { SUPPORTED_LANGUAGES } from "../types.js";

interface HeaderProps {
  roomId: string;
  roomTitle?: string;
  language: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
  participants: Participant[];
  currentUser: Participant | null;
  onRunCode: () => void;
  isRunning: boolean;
  onResetCode: () => void;
  onLeaveRoom: () => void;
  onCopyRoomId: () => void;
  onShareLink: () => void;
  isSynced: boolean;
  onOpenRunnerSettings: () => void;
  isCustomVm: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  roomId,
  roomTitle,
  language,
  onLanguageChange,
  participants,
  currentUser,
  onRunCode,
  isRunning,
  onResetCode,
  onLeaveRoom,
  onCopyRoomId,
  onShareLink,
  isSynced,
  onOpenRunnerSettings,
  isCustomVm,
}) => {
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const currentLangObj: LanguageOption =
    SUPPORTED_LANGUAGES.find((l) => l.id === language) ||
    SUPPORTED_LANGUAGES[0];

  const handleCopyId = () => {
    onCopyRoomId();
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  return (
    <header className="room-header">
      <div className="room-header__group">
        <Brand compact to="/dashboard" />
        <div className="room-divider hidden sm:block" />
        {roomTitle && roomTitle !== `Room ${roomId}` ? (
          <span
            className="hidden xl:inline text-xs font-medium truncate max-w-[160px]"
            style={{ color: "var(--text)" }}
            title={roomTitle}
          >
            {roomTitle}
          </span>
        ) : null}
        <div className="room-id-pill">
          <span>{roomId}</span>
          <button
            type="button"
            onClick={handleCopyId}
            title="Copy Room ID"
            style={{
              display: "grid",
              placeItems: "center",
              width: 24,
              height: 24,
              borderRadius: 4,
              border: 0,
              background: "transparent",
              color: copiedId ? "var(--success)" : "var(--muted)",
              cursor: "pointer",
            }}
          >
            {copiedId ? <Check size={13} /> : <Copy size={13} />}
          </button>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onShareLink}
          className="hidden md:inline-flex"
          title="Copy Invitation Link"
        >
          <Share2 size={13} style={{ color: "var(--accent)" }} />
          <span>Share</span>
        </Button>
        <div className="room-sync-status hidden lg:inline-flex">
          <span className={`room-sync-dot${isSynced ? " room-sync-dot--live" : ""}`} />
          <span>{isSynced ? "Synced" : "Syncing..."}</span>
        </div>
      </div>
      <div className="room-lang-dropdown">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setLangDropdownOpen((open) => !open)}
        >
          <span style={{ display: "inline-grid", placeItems: "center", width: 20, height: 20, borderRadius: 4, background: "var(--accent-soft)", color: "var(--accent)", fontFamily: "var(--font-mono)", fontSize: 10, fontWeight: 700 }}>
            {currentLangObj.iconName}
          </span>
          <span>{currentLangObj.name}</span>
          <ChevronDown size={13} style={{ color: "var(--muted)" }} />
        </Button>
        {langDropdownOpen ? (
          <div className="room-lang-menu">
            <div className="room-lang-menu__label">Room language</div>
            {SUPPORTED_LANGUAGES.map((lang) => (
              <button
                key={lang.id}
                type="button"
                onClick={() => {
                  onLanguageChange(lang.id);
                  setLangDropdownOpen(false);
                }}
                className={`room-lang-menu__item${language === lang.id ? " room-lang-menu__item--active" : ""}`}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ display: "inline-grid", placeItems: "center", width: 20, height: 20, borderRadius: 4, background: "var(--bg-raised)", border: "1px solid var(--border)", fontFamily: "var(--font-mono)", fontSize: 10, fontWeight: 700 }}>
                    {lang.iconName}
                  </span>
                  <span>{lang.name}</span>
                </span>
                {language === lang.id ? <Check size={13} /> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="room-header__group">
        <div className="room-avatars hidden sm:flex" title="Connected collaborators">
          {participants.slice(0, 4).map((p) => (
            <div
              key={p.id}
              className="room-avatar-dot"
              style={{ backgroundColor: p.color }}
              title={`${p.username}${p.id === currentUser?.id ? " (You)" : ""}`}
            >
              {p.username.charAt(0).toUpperCase()}
            </div>
          ))}
          {participants.length > 4 ? (
            <div className="room-avatar-dot" style={{ backgroundColor: "var(--surface)", color: "var(--text-secondary)", fontSize: 10 }}>
              +{participants.length - 4}
            </div>
          ) : null}
        </div>
        <ThemeToggle />
        <Button type="button" variant="ghost" size="icon" onClick={onResetCode} title="Reset to starter template">
          <RotateCcw size={15} />
        </Button>
        <Button type="button" variant={isCustomVm ? "secondary" : "outline"} size="sm" onClick={onOpenRunnerSettings} className="hidden md:inline-flex" title={isCustomVm ? "Connected to custom VM runner" : "Using public Judge0 queue"} style={isCustomVm ? { borderColor: "color-mix(in srgb, var(--accent) 45%, var(--border))", color: "var(--accent)" } : undefined}>
          <Server size={13} />
          <span>{isCustomVm ? "VM Runner" : "Runner: Public"}</span>
        </Button>
        <Button type="button" variant="primary" size="sm" onClick={onRunCode} disabled={isRunning} title="Run code via Judge0 (Ctrl+Enter / Cmd+Enter)">
          {isRunning ? <Loader2 size={14} className="animate-spin" /> : <Play size={13} fill="currentColor" />}
          <span>{isRunning ? "Running..." : "Run"}</span>
        </Button>
        <div className="room-divider" />
        <Button type="button" variant="ghost" size="icon" onClick={onLeaveRoom} title="Leave room and return to workspace">
          <LogOut size={15} />
        </Button>
      </div>
    </header>
  );
};