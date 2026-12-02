import {
  SupportedLanguage,
  RunCodeResponse,
  LANGUAGE_IDS,
  STARTER_CODE,
} from "./types.js";

// Judge0 language IDs
export { LANGUAGE_IDS, STARTER_CODE };

const GODBOLT_COMPILERS: Partial<Record<SupportedLanguage, string>> = {
  cpp: "g132",
  python: "python312",
  java: "java2102",
};

function stripAnsi(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\x1B\[[0-9;]*[A-Za-z]/g, "");
}

function formatUpstreamError(
  status: number,
  rawBody: string,
  contentType?: string | null,
): string {
  const trimmed = rawBody.trim();
  if (!trimmed) {
    return `Execution server returned HTTP ${status}.`;
  }

  try {
    const jsonErr = JSON.parse(trimmed) as {
      message?: string;
      error?: string;
    };
    const msg = jsonErr.message || jsonErr.error;
    if (typeof msg === "string" && msg.trim()) {
      return msg.trim().slice(0, 280);
    }
  } catch {
    // Not JSON
  }

  const looksLikeHtml =
    Boolean(contentType?.toLowerCase().includes("text/html")) ||
    /^<(?:!doctype|html)\b/i.test(trimmed) ||
    /<html\b/i.test(trimmed);

  if (looksLikeHtml) {
    const titleMatch = trimmed.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch?.[1]?.replace(/\s+/g, " ").trim();
    if (title) {
      return `Upstream execution server returned HTTP ${status} (${title}).`;
    }
    return `Upstream execution server returned an HTML error page (HTTP ${status}).`;
  }

  return trimmed.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 280);
}

interface GodboltLine {
  text?: string;
}

interface GodboltResponse {
  code?: number;
  didExecute?: boolean;
  timedOut?: boolean;
  execTime?: number | string;
  stdout?: GodboltLine[];
  stderr?: GodboltLine[];
  buildResult?: {
    code?: number;
    stdout?: GodboltLine[];
    stderr?: GodboltLine[];
  };
}

function joinGodboltLines(lines?: GodboltLine[]): string {
  if (!Array.isArray(lines) || lines.length === 0) return "";
  return stripAnsi(lines.map((line) => line.text ?? "").join("\n")).trimEnd();
}

async function executeViaGodbolt(
  sourceCode: string,
  language: SupportedLanguage,
  stdin?: string,
): Promise<RunCodeResponse | null> {
  const compilerId = GODBOLT_COMPILERS[language];
  if (!compilerId) return null;

  const preparedSource =
    language === "java"
      ? sourceCode.replace(
          /\bpublic\s+(class|interface|enum|record)\s+Main\b/,
          "$1 Main",
        )
      : sourceCode;

  const runnerInfo = {
    name: "Public Sandbox Fallback (Compiler Explorer)",
    url: "https://godbolt.org",
    isCustomVm: false,
  };

  try {
    const res = await fetch(`https://godbolt.org/api/compiler/${compilerId}/compile`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        source: preparedSource,
        options: {
          compilerOptions: { executorRequest: true },
          executeParameters: {
            args: "",
            stdin: stdin || "",
          },
        },
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as GodboltResponse;
    const stdout = joinGodboltLines(data.stdout);
    const runtimeStderr = joinGodboltLines(data.stderr);
    const buildStderr = joinGodboltLines(data.buildResult?.stderr);
    const buildCode = data.buildResult?.code ?? 0;

    if (buildCode !== 0 || (!data.didExecute && buildStderr)) {
      return {
        success: false,
        stdout: stdout || null,
        stderr: null,
        compile_output: buildStderr || runtimeStderr || "Compilation failed.",
        time: null,
        memory: null,
        status: { id: 6, description: "Compilation Error" },
        runnerInfo,
      };
    }

    if (data.timedOut) {
      return {
        success: false,
        stdout: stdout || null,
        stderr: runtimeStderr || null,
        status: { id: 5, description: "Time Limit Exceeded" },
        error: "Execution timed out in the public sandbox.",
        runnerInfo,
      };
    }

    const exitCode = typeof data.code === "number" ? data.code : 0;
    const isSuccess = exitCode === 0;
    const execMs =
      typeof data.execTime === "number"
        ? data.execTime
        : typeof data.execTime === "string"
          ? Number.parseFloat(data.execTime)
          : NaN;
    const formattedTime = Number.isFinite(execMs)
      ? (execMs / 1000).toFixed(3)
      : null;

    return {
      success: isSuccess,
      stdout: stdout || null,
      stderr: runtimeStderr || null,
      compile_output: null,
      time: formattedTime,
      memory: null,
      status: {
        id: isSuccess ? 3 : 11,
        description: isSuccess ? "Accepted" : `Runtime Error (exit ${exitCode})`,
      },
      runnerInfo,
    };
  } catch {
    return null;
  }
}

async function executeViaWandbox(
  sourceCode: string,
  stdin?: string,
): Promise<RunCodeResponse | null> {
  const runnerInfo = {
    name: "Public Sandbox Fallback (Wandbox)",
    url: "https://wandbox.org",
    isCustomVm: false,
  };

  try {
    const res = await fetch("https://wandbox.org/api/compile.json", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        compiler: "nodejs-20.17.0",
        code: sourceCode,
        stdin: stdin || "",
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as {
      status?: string;
      program_output?: string;
      program_error?: string;
      compiler_error?: string;
      compiler_output?: string;
    };

    const compilerError = (data.compiler_error || "").trim();
    if (
      compilerError.includes("OCI runtime error") ||
      compilerError.includes("crun:")
    ) {
      return null;
    }

    const exitCode = Number.parseInt(data.status ?? "0", 10);
    const isSuccess = exitCode === 0;

    return {
      success: isSuccess,
      stdout: data.program_output || null,
      stderr: data.program_error || compilerError || null,
      compile_output: data.compiler_output || null,
      time: null,
      memory: null,
      status: {
        id: isSuccess ? 3 : 11,
        description: isSuccess ? "Accepted" : `Runtime Error (exit ${exitCode})`,
      },
      runnerInfo,
    };
  } catch {
    return null;
  }
}

async function tryPublicFallback(
  sourceCode: string,
  language: SupportedLanguage,
  stdin: string | undefined,
  upstreamErrorMessage: string,
): Promise<RunCodeResponse> {
  if (language === "javascript") {
    const wandboxResult = await executeViaWandbox(sourceCode, stdin);
    if (wandboxResult) {
      return wandboxResult;
    }

    return {
      success: false,
      status: { id: -2, description: "Public Runners Unavailable" },
      error: upstreamErrorMessage,
      details:
        "The public Judge0 CE server is temporarily unreachable. Falling back to isolated browser sandbox or connect your own VM in Runner Settings.",
      allowClientFallback: true,
      runnerInfo: {
        name: "Public Judge0 CE",
        url: "https://ce.judge0.com",
        isCustomVm: false,
      },
    };
  }

  const godboltResult = await executeViaGodbolt(sourceCode, language, stdin);
  if (godboltResult) {
    return godboltResult;
  }

  return {
    success: false,
    status: { id: -2, description: "Public Runners Unavailable" },
    error: upstreamErrorMessage,
    details:
      "Both the public Judge0 CE queue and fallback sandbox failed to respond. Connect your own VM in Runner Settings for instant execution.",
    runnerInfo: {
      name: "Public Judge0 CE",
      url: "https://ce.judge0.com",
      isCustomVm: false,
    },
  };
}

export async function testRunnerConnection(
  targetUrl: string,
  apiKey?: string,
): Promise<{ ok: boolean; version?: string; message: string }> {
  try {
    let cleanUrl = targetUrl.trim();
    if (!cleanUrl.startsWith("http://") && !cleanUrl.startsWith("https://")) {
      cleanUrl = `http://${cleanUrl}`;
    }
    cleanUrl = cleanUrl.replace(/\/$/, "");

    const headers: Record<string, string> = {};
    if (apiKey?.trim()) {
      headers["x-rapidapi-key"] = apiKey.trim();
      headers["X-Auth-Token"] = apiKey.trim();
    }

    const testEndpoint = `${cleanUrl}/about`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const res = await fetch(testEndpoint, { headers, signal: controller.signal });
    clearTimeout(timeout);

    if (res.ok) {
      const data = (await res.json()) as { version?: string };
      return {
        ok: true,
        version: data.version || "Connected",
        message: `Successfully connected to Judge0 ${
          data.version ? `(v${data.version})` : ""
        } on your VM!`,
      };
    }

    // Try fallback check to /languages
    const langRes = await fetch(`${cleanUrl}/languages`, { headers });
    if (langRes.ok) {
      return {
        ok: true,
        version: "Detected",
        message: "Successfully connected to Judge0 execution engine on your VM!",
      };
    }

    return {
      ok: false,
      message: `VM responded with HTTP ${res.status}. Ensure Judge0 server is running on port 2358.`,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      message: `Failed to reach VM endpoint: ${errorMsg}. Check that your VM's firewall permits inbound traffic on port 2358.`,
    };
  }
}

export async function executeCode(
  sourceCode: string,
  language: SupportedLanguage,
  stdin?: string,
  customRunnerUrl?: string,
  customApiKey?: string,
): Promise<RunCodeResponse> {
  if (!sourceCode || sourceCode.trim() === "") {
    return {
      success: false,
      status: { id: 0, description: "Empty Code" },
      error: "Cannot execute empty source code. Please write some code first.",
    };
  }

  if (sourceCode.length > 64 * 1024) {
    return {
      success: false,
      status: { id: 0, description: "Payload Too Large" },
      error: "Source code exceeds maximum limit of 64KB.",
    };
  }

  const languageId = LANGUAGE_IDS[language] || 102;
  const isCustomVm = Boolean(customRunnerUrl?.trim());
  const envJudge0Url = process.env.JUDGE0_API_URL?.trim();
  const apiKey = customApiKey?.trim() || process.env.JUDGE0_API_KEY?.trim() || "";
  const isDefaultPublicRunner = !isCustomVm && !envJudge0Url && !apiKey;

  let baseUrl = customRunnerUrl?.trim() || envJudge0Url;
  const apiHost =
    process.env.JUDGE0_API_HOST?.trim() ||
    (apiKey && !isCustomVm ? "judge0-ce.p.rapidapi.com" : "");

  if (!baseUrl) {
    baseUrl = apiKey ? "https://judge0-ce.p.rapidapi.com" : "https://ce.judge0.com";
  }

  if (!baseUrl.startsWith("http://") && !baseUrl.startsWith("https://")) {
    baseUrl = `http://${baseUrl}`;
  }
  baseUrl = baseUrl.replace(/\/$/, "");

  const runnerInfo = {
    name: isCustomVm
      ? "Custom VM (Self-Hosted Judge0)"
      : baseUrl.includes("rapidapi")
        ? "RapidAPI Judge0"
        : "Public Judge0 CE",
    url: baseUrl,
    isCustomVm,
  };

  const headers: Record<string, string> = { "Content-Type": "application/json" };

  if (apiKey) {
    headers["x-rapidapi-key"] = apiKey;
    headers["X-Auth-Token"] = apiKey;
    if (apiHost) {
      headers["x-rapidapi-host"] = apiHost;
    }
  }

  try {
    const submitUrl = `${baseUrl}/submissions?base64_encoded=false`;
    const submissionBody: Record<string, unknown> = {
      source_code: sourceCode,
      language_id: languageId,
      stdin: stdin || "",
    };

    const submitRes = await fetch(submitUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(submissionBody),
      signal: AbortSignal.timeout(isDefaultPublicRunner ? 8000 : 15000),
    });

    if (!submitRes.ok) {
      const errText = await submitRes.text();
      const cleanMessage = formatUpstreamError(
        submitRes.status,
        errText,
        submitRes.headers.get("content-type"),
      );

      if (
        isDefaultPublicRunner &&
        (submitRes.status >= 500 || submitRes.status === 429)
      ) {
        return await tryPublicFallback(
          sourceCode,
          language,
          stdin,
          `Submission failed: ${cleanMessage}`,
        );
      }

      return {
        success: false,
        status: {
          id: submitRes.status,
          description: `Judge0 HTTP Error ${submitRes.status}`,
        },
        error: `Submission failed: ${cleanMessage}`,
        details: isCustomVm
          ? "Check that Judge0 server and workers are running on your VM."
          : apiKey
            ? "Check your Judge0 / RapidAPI credentials."
            : "The public Judge0 CE server is busy or rate limited. Connect your own VM in Runner Settings for instant execution.",
        runnerInfo,
      };
    }

    const submitData = (await submitRes.json()) as { token?: string };
    const token = submitData.token;

    if (!token) {
      if (isDefaultPublicRunner) {
        return await tryPublicFallback(
          sourceCode,
          language,
          stdin,
          "Judge0 did not return a submission token.",
        );
      }
      return {
        success: false,
        status: { id: 0, description: "No Token" },
        error: "Judge0 did not return a submission token.",
        runnerInfo,
      };
    }

    const maxAttempts = isCustomVm ? 25 : isDefaultPublicRunner ? 15 : 40;
    const intervalMs = isCustomVm ? 400 : 800;
    const pollUrl = `${baseUrl}/submissions/${token}?base64_encoded=false`;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, intervalMs));

      const pollRes = await fetch(pollUrl, {
        headers,
        signal: AbortSignal.timeout(5000),
      });
      if (!pollRes.ok) {
        continue;
      }

      const pollData = (await pollRes.json()) as {
        status?: { id: number; description: string };
        stdout?: string | null;
        stderr?: string | null;
        compile_output?: string | null;
        message?: string | null;
        time?: string | null;
        memory?: number | null;
      };

      const statusId = pollData.status?.id || 1;

      if (statusId > 2) {
        const isAccepted = statusId === 3;
        return {
          success: isAccepted,
          stdout: pollData.stdout || null,
          stderr: pollData.stderr || null,
          compile_output: pollData.compile_output || null,
          message: pollData.message || null,
          time: pollData.time || null,
          memory: pollData.memory || null,
          status: {
            id: statusId,
            description: pollData.status?.description || "Executed",
          },
          runnerInfo,
        };
      }
    }

    if (isDefaultPublicRunner) {
      return await tryPublicFallback(
        sourceCode,
        language,
        stdin,
        "Execution timed out in the public Judge0 queue.",
      );
    }

    return {
      success: false,
      status: { id: 1, description: "Queued (Timeout)" },
      error: isCustomVm
        ? "Execution timed out on your VM. Check that Judge0 worker docker container is active."
        : "Execution timed out in the public Judge0 queue.",
      details: isCustomVm
        ? "Ensure `docker-compose up -d server workers` are healthy on your VM."
        : "The public Judge0 server (ce.judge0.com) has a congested queue. Connect your own VM via Runner Settings for zero-wait execution.",
      runnerInfo,
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);

    if (isDefaultPublicRunner) {
      return await tryPublicFallback(
        sourceCode,
        language,
        stdin,
        `Public Judge0 server unavailable: ${errorMsg}`,
      );
    }

    return {
      success: false,
      status: { id: -1, description: "Network/Service Error" },
      error: `Failed to communicate with Judge0 at ${baseUrl}: ${errorMsg}`,
      details: isCustomVm
        ? "Ensure your VM is online and port 2358 is open in your cloud firewall/security group."
        : "Check your internet connection or configure a custom VM runner.",
      runnerInfo,
    };
  }
}