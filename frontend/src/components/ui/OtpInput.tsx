import React, { useRef } from "react";

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function OtpInput({ value, onChange, disabled = false }: OtpInputProps) {
  const inputsRef = useRef<HTMLInputElement[]>([]);

  const handleInput = (
    event: React.ChangeEvent<HTMLInputElement>,
    index: number,
  ) => {
    const digit = event.target.value.replace(/\D/g, "").slice(-1);
    const digits = value.split("");
    if (digit) {
      digits[index] = digit;
    } else {
      digits.splice(index, 1);
    }
    onChange(digits.join("").slice(0, 6));
    if (digit) {
      inputsRef.current[Math.min(index + 1, 5)]?.focus();
    }
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    index: number,
  ) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const digits = value.split("");
      const target = digits[index] ? index : index - 1;
      if (target >= 0) {
        digits.splice(target, 1);
        onChange(digits.join(""));
        inputsRef.current[target]?.focus();
      }
    }
    if (e.key === "ArrowLeft") {
      inputsRef.current[index - 1]?.focus();
    }
    if (e.key === "ArrowRight") {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (
    event: React.ClipboardEvent<HTMLInputElement>,
    index: number,
  ) => {
    event.preventDefault();
    const pastedDigits = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6 - index);
    const digits = value.split("");
    for (let offset = 0; offset < pastedDigits.length; offset += 1) {
      digits[index + offset] = pastedDigits[offset]!;
    }
    onChange(digits.join("").slice(0, 6));
    inputsRef.current[Math.min(index + pastedDigits.length, 5)]?.focus();
  };

  return (
    <div className="otp-input">
      {Array.from({ length: 6 }).map((_, index) => {
        const digit = value[index] || "";
        return (
          <input
            key={index}
            ref={(el: HTMLInputElement) => {
              inputsRef.current[index] = el;
            }}
            type="text"
            maxLength={1}
            value={digit}
            disabled={disabled}
            onChange={(e) => handleInput(e, index)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            onPaste={(e) => handlePaste(e, index)}
            aria-label={`Verification code digit ${index + 1} of 6`}
            autoComplete="one-time-code"
            inputMode="numeric"
            className="otp-input__field"
            style={{
              width: 34,
              height: 46,
              textAlign: "center",
              fontSize: 20,
              fontWeight: 600,
              fontFamily: "var(--font-mono)",
              border: `1px solid ${
                digit ? "var(--border-strong)" : "var(--border)"
              }`,
              borderRadius: 6,
              background: "var(--bg-raised)",
              color: "var(--text)",
            }}
          />
        );
      })}
    </div>
  );
}
