import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { useCallback, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import { Button } from "../../components/ui/Button";
import { Field } from "../../components/ui/Field";
import { EmailOtpChallenge } from "../../components/auth/EmailOtpChallenge";
import { SessionLoading } from "../../components/auth/SessionLoading";
import { useAuth } from "../../providers/useAuth";
import { AuthLayout } from "./AuthLayout";

const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().optional(),
  otp: z.string().optional(),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [loginMode, setLoginMode] = useState<"password" | "otp">("password");
  const { signIn, signInWithOtp, status } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination =
    (location.state as { from?: string } | null)?.from ?? "/dashboard";
  const [notice, setNotice] = useState(
    (location.state as { notice?: string } | null)?.notice ?? "",
  );
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    control,
    setValue,
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", otp: "" },
  });
  const email = useWatch({ control, name: "email" });
  const otp = useWatch({ control, name: "otp" }) ?? "";
  const updateOtp = useCallback(
    (value: string) =>
      setValue("otp", value, { shouldDirty: true, shouldValidate: true }),
    [setValue],
  );

  async function onSubmit(values: LoginValues) {
    setNotice("");
    try {
      if (loginMode === "otp") {
        if (!values.otp || !/^\d{6}$/.test(values.otp)) {
          setNotice("Enter the 6-digit code sent to your email.");
          return;
        }
        await signInWithOtp(values.email, values.otp);
      } else {
        if (!values.password) {
          setNotice("Enter your password.");
          return;
        }
        await signIn(values.email, values.password);
      }
      navigate(destination, { replace: true });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to sign in.");
    }
  }

  if (status === "loading") {
    return <SessionLoading />;
  }

  if (status === "authenticated") {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <AuthLayout mode="login">
      <div className="auth-heading">
        <span className="auth-heading__icon">
          <KeyRound size={18} />
        </span>
        <p className="eyebrow">Welcome back</p>
        <h1>
          Pick up where
          <br />
          you left off.
        </h1>
        <p>Your room is better with you in it.</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          {...register("email")}
          error={errors.email?.message}
        />
        {loginMode === "otp" ? (
          <EmailOtpChallenge
            email={email}
            value={otp}
            onChange={updateOtp}
            disabled={isSubmitting}
          />
        ) : (
          <div className="field">
            <div className="field__label-row">
              <label className="field__label" htmlFor="password">
                Password
              </label>
              <Link className="text-button" to="/forgot-password">
                Forgot password?
              </Link>
            </div>
            <div className="password-field">
              <input
                id="password"
                className={`field__input${errors.password ? " field__input--error" : ""}`}
                type={passwordVisible ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Your password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "password-error" : undefined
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
              <span className="field__error" id="password-error" role="alert">
                {errors.password.message}
              </span>
            )}
          </div>
        )}
        <Button
          type="submit"
          className="auth-submit"
          size="lg"
          disabled={isSubmitting}
        >
          {isSubmitting
            ? "Please wait…"
            : loginMode === "otp"
              ? "Sign in with code"
              : "Continue"}{" "}
          <span aria-hidden="true">→</span>
        </Button>
        <button
          className="text-button"
          type="button"
          onClick={() => {
            setNotice("");
            setLoginMode((mode) => (mode === "password" ? "otp" : "password"));
          }}
        >
          {loginMode === "password"
            ? "Sign in with an email code instead"
            : "Use your password instead"}
        </button>
        {notice && (
          <p className="form-notice" role="status">
            {notice}
          </p>
        )}
      </form>
    </AuthLayout>
  );
}
