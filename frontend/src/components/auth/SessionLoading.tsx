import { Code2 } from "lucide-react";

export function SessionLoading({
  message = "Checking your session…",
}: {
  message?: string;
}) {
  return (
    <main className="session-check" role="status" aria-live="polite">
      <div className="session-check__visual" aria-hidden="true">
        <span className="session-check__orbit session-check__orbit--outer">
          <i />
        </span>
        <span className="session-check__orbit session-check__orbit--inner" />
        <span className="session-check__core">
          <Code2 size={26} strokeWidth={1.8} />
        </span>
      </div>
      <div className="session-check__copy">
        <p className="session-check__eyebrow">SYNCODE / SESSION</p>
        <h1>{message}</h1>
        <p className="session-check__hint">
          Getting your workspace ready.
        </p>
      </div>
      <div className="session-check__progress" aria-hidden="true">
        <span />
      </div>
    </main>
  );
}
