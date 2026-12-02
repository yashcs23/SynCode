import type { RunCodeResponse } from "../types.js";

const SANDBOX_TIMEOUT_MS = 3000;

export function executeJavaScriptInSandbox(
  sourceCode: string,
  stdin: string,
): Promise<RunCodeResponse> {
  return new Promise((resolve) => {
    const runId = `js-run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.style.display = "none";

    let settled = false;
    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
      iframe.remove();
    };

    const finish = (response: RunCodeResponse) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(response);
    };

    const timer = window.setTimeout(() => {
      finish({
        success: false,
        status: { id: 5, description: "Time Limit Exceeded" },
        error: "JavaScript execution timed out after 3 seconds in browser sandbox.",
        runnerInfo: {
          name: "Browser Isolated Sandbox (Fallback)",
          url: "sandbox://iframe",
          isCustomVm: false,
        },
      });
    }, SANDBOX_TIMEOUT_MS);

    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow) return;
      const payload = event.data as
        | {
            runId?: string;
            ok?: boolean;
            stdout?: string;
            stderr?: string;
            durationMs?: number;
          }
        | undefined;
      if (!payload || payload.runId !== runId) return;

      const isSuccess = Boolean(payload.ok);
      finish({
        success: isSuccess,
        stdout: payload.stdout || null,
        stderr: payload.stderr || null,
        time:
          typeof payload.durationMs === "number"
            ? (payload.durationMs / 1000).toFixed(3)
            : null,
        memory: null,
        status: {
          id: isSuccess ? 3 : 11,
          description: isSuccess
            ? "Accepted (Browser Sandbox)"
            : "Runtime Error (Browser Sandbox)",
        },
        runnerInfo: {
          name: "Browser Isolated Sandbox (Fallback)",
          url: "sandbox://iframe",
          isCustomVm: false,
        },
      });
    };

    window.addEventListener("message", onMessage);

    const serializedCode = JSON.stringify(sourceCode).replace(/</g, "\\u003c");
    const serializedStdin = JSON.stringify(stdin).replace(/</g, "\\u003c");
    const serializedRunId = JSON.stringify(runId).replace(/</g, "\\u003c");

    // Opaque-origin sandboxed iframe: no parent DOM, cookie, localStorage, or same-origin API access.
    iframe.srcdoc = `<!doctype html>
<html>
<head><meta charset="utf-8"></head>
<body>
<script>
(function() {
  var runId = ${serializedRunId};
  var stdinText = ${serializedStdin};
  var stdinLines = stdinText.length ? stdinText.replace(/\\r\\n/g, "\\n").split("\\n") : [];
  var lineIdx = 0;
  var out = [];
  var err = [];
  function format(value) {
    if (typeof value === "string") return value;
    if (value instanceof Error) return value.name + ": " + value.message;
    try {
      return JSON.stringify(value);
    } catch (e) {
      return String(value);
    }
  }
  var originalConsole = window.console;

  window.console = {
    log: function() { out.push(Array.prototype.map.call(arguments, format).join(" ")); },
    info: function() { out.push(Array.prototype.map.call(arguments, format).join(" ")); },
    warn: function() { err.push(Array.prototype.map.call(arguments, format).join(" ")); },
    error: function() { err.push(Array.prototype.map.call(arguments, format).join(" ")); },
    clear: function() { out.length = 0; },
    dir: function(v) { out.push(format(v)); },
    table: function(v) { out.push(format(v)); },
    time: originalConsole && originalConsole.time ? originalConsole.time.bind(originalConsole) : function() {},
    timeEnd: originalConsole && originalConsole.timeEnd ? originalConsole.timeEnd.bind(originalConsole) : function() {}
  };

  window.readline = function() {
    return lineIdx < stdinLines.length ? stdinLines[lineIdx++] : "";
  };
  window.prompt = window.readline;
  window.require = function(mod) {
    if (mod === "fs") {
      return {
        readFileSync: function(fd) {
          if (fd === 0) return stdinText;
          throw new Error("File access is disabled in browser sandbox.");
        }
      };
    }
    throw new Error("Module '" + mod + "' is unavailable in browser sandbox.");
  };

  var start = performance.now();
  var ok = true;
  try {
    var fn = new Function(${serializedCode});
    fn();
  } catch (e) {
    ok = false;
    err.push(e && e.stack ? String(e.stack) : format(e));
  }
  var durationMs = Math.max(0, Math.round(performance.now() - start));

  window.parent.postMessage({
    runId: runId,
    ok: ok,
    stdout: out.join("\\n"),
    stderr: err.join("\\n"),
    durationMs: durationMs
  }, "*");
})();
</script>
</body>
</html>`;

    document.body.appendChild(iframe);
  });
}
