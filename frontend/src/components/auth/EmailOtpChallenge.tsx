import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { OtpInput } from "../ui/OtpInput";
import { ApiError, api } from "../../lib/api";

interface EmailOtpChallengeProps {
  email: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
  initialCooldownSeconds?: number;
}

export function EmailOtpChallenge({
  email,
  value,
  onChange,
  disabled = false,
  error,
  initialCooldownSeconds = 0,
}: EmailOtpChallengeProps) {
  const [cooldown, setCooldown] = useState(initialCooldownSeconds);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const [sendFailed, setSendFailed] = useState(false);
  const previousEmail = useRef(email);
  const validEmail = z.email().safeParse(email).success;

  useEffect(() => {
    if (previousEmail.current !== email) {
      previousEmail.current = email;
      setCooldown(0);
      setNotice("");
      setSendFailed(false);
      onChange("");
    }
  }, [email, onChange]);

  useEffect(() => {
    if (cooldown === 0) return;
    const timer = window.setTimeout(
      () => setCooldown((seconds) => Math.max(seconds - 1, 0)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function sendCode() {
    if (!validEmail || sending || cooldown > 0) return;
    setNotice("");
    setSendFailed(false);
    setSending(true);
    try {
      const response = await api.sendEmailOtp(email);
      setCooldown(response.cooldownSeconds);
      setNotice("Code sent. It expires in 5 minutes.");
    } catch (sendError) {
      if (sendError instanceof ApiError && sendError.status === 429) {
        setCooldown(30);
      }
      setSendFailed(true);
      setNotice(
        sendError instanceof Error
          ? sendError.message
          : "Unable to send a verification code.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="field">
      <div className="field__label-row">
        <span className="field__label">Email verification code</span>
        <button
          className="text-button"
          type="button"
          onClick={() => void sendCode()}
          disabled={disabled || sending || !validEmail || cooldown > 0}
        >
          {sending
            ? "Sending…"
            : cooldown > 0
              ? `Resend in ${cooldown}s`
              : "Send code"}
        </button>
      </div>
      <OtpInput value={value} onChange={onChange} disabled={disabled} />
      {error && (
        <span className="field__error" role="alert">
          {error}
        </span>
      )}
      {notice && (
        <span
          className={sendFailed ? "field__error" : "field__hint"}
          role={sendFailed ? "alert" : "status"}
        >
          {notice}
        </span>
      )}
    </div>
  );
}
