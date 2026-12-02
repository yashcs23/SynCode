import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const vitePort = Number(env.VITE_PORT || process.env.VITE_PORT || 5173);
  const backendPort = env.BACKEND_PORT || process.env.BACKEND_PORT || "3000";

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      dedupe: ["react", "react-dom"],
      alias: {
        "monaco-editor/esm/vs/editor/editor.api.js": fileURLToPath(
          new URL(
            "../node_modules/monaco-editor/esm/vs/editor/editor.api.js",
            import.meta.url,
          ),
        ),
      },
    },
    server: {
      host: "0.0.0.0",
      port: vitePort,
      allowedHosts: true,
      proxy: {
        "/api": `http://127.0.0.1:${backendPort}`,
        "/socket.io": {
          target: `http://127.0.0.1:${backendPort}`,
          ws: true,
        },
        "/yws": {
          target: `http://127.0.0.1:${backendPort}`,
          ws: true,
        },
      },
    },
  };
});
