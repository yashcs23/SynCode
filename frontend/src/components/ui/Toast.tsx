import { useEffect } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export interface ToastItem {
  id: string;
  type: "success" | "error" | "info";
  message: string;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: ToastContainerProps) {
  return (
    <div className="syncode-toasts">
      {toasts.map((toast) => (
        <ToastMessage key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function ToastMessage({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, 3500);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const icons = {
    success: (
      <CheckCircle2
        size={16}
        style={{ color: "var(--success)", flexShrink: 0 }}
      />
    ),
    error: (
      <AlertCircle size={16} style={{ color: "var(--error)", flexShrink: 0 }} />
    ),
    info: (
      <Info size={16} style={{ color: "var(--accent)", flexShrink: 0 }} />
    ),
  };

  return (
    <div
      className={`syncode-toast syncode-toast--${toast.type}`}
      role="status"
    >
      <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
        {icons[toast.type]}
        <span>{toast.message}</span>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        style={{
          background: "transparent",
          border: 0,
          color: "var(--muted)",
          cursor: "pointer",
          padding: "2px",
          display: "grid",
          placeItems: "center",
        }}
        aria-label="Dismiss"
      >
        <X size={14} />
      </button>
    </div>
  );
}