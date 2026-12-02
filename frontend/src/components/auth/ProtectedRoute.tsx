import { Navigate, Outlet, useLocation } from "react-router-dom";
import { SessionLoading } from "./SessionLoading";
import { useAuth } from "../../providers/useAuth";

export function ProtectedRoute() {
  const { status, unavailableReason, refresh } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <SessionLoading />;
  }

  if (status === "unavailable") {
    return (
      <main className="auth-page" role="alert">
        <p>Syncode could not verify your session.</p>
        {unavailableReason ? (
          <p className="field-hint">{unavailableReason}</p>
        ) : null}
        <button
          type="button"
          className="text-button"
          onClick={() => void refresh()}
        >
          Try again
        </button>
      </main>
    );
  }

  if (status === "unauthenticated") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
