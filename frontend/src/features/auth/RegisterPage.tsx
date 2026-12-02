import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, UserRoundPlus } from "lucide-react";
import { useCallback, useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useNavigate } from "react-router-dom";
import { z } from "zod";
import { Button } from "../../components/ui/Button";
import { Field } from "../../components/ui/Field";
import { EmailOtpChallenge } from "../../components/auth/EmailOtpChallenge";
import { SessionLoading } from "../../components/auth/SessionLoading";
import { api } from "../../lib/api";
import { useAuth } from "../../providers/useAuth";
import { AuthLayout } from "./AuthLayout";

const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Enter at least 2 characters."),
    email: z.email("Enter a valid email address."),
    password: z.string().min(8, "Use at least 8 characters."),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type RegisterValues = z.infer<typeof registerSchema>;
type PendingRegistration = Pick<RegisterValues, "name" | "email" | "password">;

export function RegisterPage() {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [notice, setNotice] = useState("");
  const [pendingRegistration, setPendingRegistration] =
    useState<PendingRegistration | null>(null);
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const { signUp, status } = useAuth();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });
  async function onSubmit(values: RegisterValues) {
    setNotice("");
    try {
      const response = await api.sendEmailOtp(values.email);
      setPendingRegistration({
        name: values.name,
        email: values.email,
        password: values.password,
      });
      setOtp("");
      setOtpError("");
      setOtpCooldown(response.cooldownSeconds);
    } catch (error) {
      setNotice(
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

  async function verifyAndCreateAccount(event: React.FormEvent) {
    event.preventDefault();
    if (!pendingRegistration) return;
    if (!/^\d{6}$/.test(otp)) {
      setOtpError("Enter the 6-digit code sent to your email.");
      return;
    }

    setOtpError("");
    setIsVerifyingOtp(true);
    try {
      await signUp({
        displayName: pendingRegistration.name,
        email: pendingRegistration.email,
        password: pendingRegistration.password,
        otp,
      });
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setOtpError(
        error instanceof Error ? error.message : "Unable to verify your email.",
      );
    } finally {
      setIsVerifyingOtp(false);
    }
  }

  function closeOtpDialog() {
    setPendingRegistration(null);
    setOtp("");
    setOtpError("");
  }

  if (status === "loading") {
    return <SessionLoading />;
  }

  if (status === "authenticated") {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <AuthLayout mode="register">
      <div className="auth-heading">
        <span className="auth-heading__icon">
          <UserRoundPlus size={18} />
        </span>
        <p className="eyebrow">Make space for good ideas</p>
        <h1>
          Build better
          <br />
          with your people.
        </h1>
        <p>Create your Syncode account to get started.</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field
          label="Your name"
          autoComplete="name"
          placeholder="Alex Rivera"
          {...register("name")}
          error={errors.name?.message}
        />
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          {...register("email")}
          error={errors.email?.message}
        />
        <div className="field">
          <label className="field__label" htmlFor="register-password">
            Password
          </label>
          <div className="password-field">
            <input
              id="register-password"
              className={`field__input${errors.password ? " field__input--error" : ""}`}
              type={passwordVisible ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? "register-password-error" : undefined
              }
              {...register("password")}
            />
            <button
              className="password-toggle"
              type="button"
              aria-label={passwordVisible ? "Hide password" : "Show password"}
              onClick={() => setPasswordVisible((visible) => !visible)}
            >
              {passwordVisible ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.password && (
            <span
              className="field__error"
              id="register-password-error"
              role="alert"
            >
              {errors.password.message}
            </span>
          )}
        </div>
        <Field
          label="Confirm password"
          type={passwordVisible ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Repeat your password"
          {...register("confirmPassword")}
          error={errors.confirmPassword?.message}
        />
        <Button
          type="submit"
          className="auth-submit"
          size="lg"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Sending verification code…" : "Create account"}{" "}
          <span aria-hidden="true">→</span>
        </Button>
        {notice && (
          <p className="form-notice" role="status">
            {notice}
          </p>
        )}
      </form>
      {pendingRegistration && (
        <div className="syncode-modal-backdrop">
          <section
            className="syncode-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="register-otp-title"
          >
            <header className="syncode-modal__header">
              <h3 id="register-otp-title">Verify your email</h3>
            </header>
            <form onSubmit={verifyAndCreateAccount}>
              <div className="syncode-modal__body">
                <p>
                  Enter the 6-digit code we sent to{" "}
                  <strong>{pendingRegistration.email}</strong>.
                </p>
                <EmailOtpChallenge
                  email={pendingRegistration.email}
                  value={otp}
                  onChange={updateOtp}
                  disabled={isVerifyingOtp}
                  error={otpError}
                  initialCooldownSeconds={otpCooldown}
                />
              </div>
              <footer className="syncode-modal__footer">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={closeOtpDialog}
                  disabled={isVerifyingOtp}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isVerifyingOtp}>
                  {isVerifyingOtp ? "Verifying…" : "Verify and create account"}
                </Button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </AuthLayout>
  );
}
