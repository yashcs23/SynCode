import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { useCallback, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { EmailOtpChallenge } from "../../components/auth/EmailOtpChallenge";
import { Button } from "../../components/ui/Button";
import { Field } from "../../components/ui/Field";
import { api } from "../../lib/api";
import { AuthLayout } from "./AuthLayout";

const emailSchema = z.object({
  email: z.email("Enter a valid email address."),
});
const passwordSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters."),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type EmailValues = z.infer<typeof emailSchema>;
type PasswordValues = z.infer<typeof passwordSchema>;

export function ForgotPasswordPage() {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [initialCooldownSeconds, setInitialCooldownSeconds] = useState(0);
  const navigate = useNavigate();
  const {
    register: registerEmail,
    handleSubmit: handleEmailSubmit,
    formState: { errors: emailErrors, isSubmitting: isSendingCode },
  } = useForm<EmailValues>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: "" },
  });
  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    formState: { errors: passwordErrors, isSubmitting: isResetting },
    reset: resetPasswordFields,
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  async function sendResetCode(values: EmailValues) {
    setRequestError("");
    try {
      const response = await api.sendEmailOtp(values.email);
      setInitialCooldownSeconds(response.cooldownSeconds);
      setPendingEmail(values.email);
      setOtp("");
      setOtpError("");
      resetPasswordFields();
    } catch (error) {
      setRequestError(
        error instanceof Error
          ? error.message
          : "Unable to send a verification code.",
      );
    }
  }

  const updateOtp = useCallback((value: string) => {
    setOtp(value);
    setOtpError("");
  }, []);

  async function resetPassword(values: PasswordValues) {
    if (!/^\d{6}$/.test(otp)) {
      setOtpError("Enter the 6-digit code sent to your email.");
      return;
    }

    setOtpError("");
    try {
      await api.resetPasswordWithOtp(pendingEmail, otp, values.password);
      navigate("/login", {
        replace: true,
        state: {
          notice: "Your password has been updated. You can now sign in.",
        },
      });
    } catch (error) {
      setOtpError(
        error instanceof Error ? error.message : "Unable to reset password.",
      );
    }
  }

  function closeDialog() {
    setPendingEmail("");
    setOtp("");
    setOtpError("");
    resetPasswordFields();
  }

  return (
    <AuthLayout mode="recovery">
      <div className="auth-heading">
        <span className="auth-heading__icon">
          <KeyRound size={18} />
        </span>
        <p className="eyebrow">Account recovery</p>
        <h1>
          Reset your
          <br />
          password.
        </h1>
        <p>We’ll send a verification code to your email address.</p>
      </div>
      <form
        className="auth-form"
        onSubmit={handleEmailSubmit(sendResetCode)}
        noValidate
      >
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          {...registerEmail("email")}
          error={emailErrors.email?.message}
        />
        <Button
          type="submit"
          className="auth-submit"
          size="lg"
          disabled={isSendingCode}
        >
          {isSendingCode ? "Sending code…" : "Send verification code"}
        </Button>
        {requestError && (
          <p className="form-notice" role="alert">
            {requestError}
          </p>
        )}
      </form>

      {pendingEmail && (
        <div className="syncode-modal-backdrop">
          <section
            className="syncode-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="password-reset-otp-title"
          >
            <header className="syncode-modal__header">
              <h3 id="password-reset-otp-title">Verify and reset password</h3>
            </header>
            <form onSubmit={handlePasswordSubmit(resetPassword)} noValidate>
              <div className="syncode-modal__body">
                <p>
                  Enter the code sent to <strong>{pendingEmail}</strong> and
                  choose a new password.
                </p>
                <EmailOtpChallenge
                  email={pendingEmail}
                  value={otp}
                  onChange={updateOtp}
                  disabled={isResetting}
                  error={otpError}
                  initialCooldownSeconds={initialCooldownSeconds}
                />
                <div className="field">
                  <label className="field__label" htmlFor="reset-new-password">
                    New password
                  </label>
                  <div className="password-field">
                    <input
                      id="reset-new-password"
                      className={`field__input${passwordErrors.password ? " field__input--error" : ""}`}
                      type={passwordVisible ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      disabled={isResetting}
                      aria-invalid={Boolean(passwordErrors.password)}
                      aria-describedby={
                        passwordErrors.password
                          ? "reset-new-password-error"
                          : undefined
                      }
                      {...registerPassword("password")}
                    />
                    <button
                      className="password-toggle"
                      type="button"
                      aria-label={
                        passwordVisible ? "Hide password" : "Show password"
                      }
                      onClick={() => setPasswordVisible((visible) => !visible)}
                      disabled={isResetting}
                    >
                      {passwordVisible ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>
                  </div>
                  {passwordErrors.password && (
                    <span
                      className="field__error"
                      id="reset-new-password-error"
                      role="alert"
                    >
                      {passwordErrors.password.message}
                    </span>
                  )}
                </div>
                <div className="field">
                  <label
                    className="field__label"
                    htmlFor="reset-confirm-password"
                  >
                    Confirm new password
                  </label>
                  <div className="password-field">
                    <input
                      id="reset-confirm-password"
                      className={`field__input${passwordErrors.confirmPassword ? " field__input--error" : ""}`}
                      type={passwordVisible ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Repeat your new password"
                      disabled={isResetting}
                      aria-invalid={Boolean(passwordErrors.confirmPassword)}
                      aria-describedby={
                        passwordErrors.confirmPassword
                          ? "reset-confirm-password-error"
                          : undefined
                      }
                      {...registerPassword("confirmPassword")}
                    />
                    <button
                      className="password-toggle"
                      type="button"
                      aria-label={
                        passwordVisible ? "Hide password" : "Show password"
                      }
                      onClick={() => setPasswordVisible((visible) => !visible)}
                      disabled={isResetting}
                    >
                      {passwordVisible ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>
                  </div>
                  {passwordErrors.confirmPassword && (
                    <span
                      className="field__error"
                      id="reset-confirm-password-error"
                      role="alert"
                    >
                      {passwordErrors.confirmPassword.message}
                    </span>
                  )}
                </div>
              </div>
              <footer className="syncode-modal__footer">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={closeDialog}
                  disabled={isResetting}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isResetting}>
                  {isResetting ? "Updating…" : "Verify and update password"}
                </Button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </AuthLayout>
  );
}
