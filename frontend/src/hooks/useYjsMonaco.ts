import { useCallback, useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { MonacoBinding } from "y-monaco";
import type { editor as MonacoEditorType } from "monaco-editor";
import { getYjsWsUrl } from "../lib/config.js";
import type { Participant, SupportedLanguage } from "../types.js";

const LANGUAGE_FILES: Record<SupportedLanguage, string> = {
  javascript: "index.js",
  python: "main.py",
  cpp: "main.cpp",
  java: "Main.java",
};

interface UseYjsMonacoProps {
  roomId: string | null;
  editor: MonacoEditorType.IStandaloneCodeEditor | null;
  currentUser: Participant | null;
  language: SupportedLanguage;
}

export function useYjsMonaco({
  roomId,
  editor,
  currentUser,
  language,
}: UseYjsMonacoProps) {
  const [isSynced, setIsSynced] = useState<boolean>(false);
  const [providerStatus, setProviderStatus] = useState<
    "connecting" | "connected" | "disconnected"
  >("disconnected");

  const docRef = useRef<Y.Doc | null>(null);
  const providerRef = useRef<WebsocketProvider | null>(null);
  const bindingRef = useRef<MonacoBinding | null>(null);

  useEffect(() => {
    if (!roomId) {
      return;
    }

    const doc = new Y.Doc();
    docRef.current = doc;

    const serverUrl = getYjsWsUrl();

    const provider = new WebsocketProvider(serverUrl, roomId, doc, {
      connect: true,
      maxBackoffTime: 5000,
    });
    providerRef.current = provider;

    provider.on(
      "status",
      (event: { status: "connecting" | "connected" | "disconnected" }) => {
        setProviderStatus(event.status);
      },
    );

    provider.on("sync", (synced: boolean) => {
      setIsSynced(synced);
    });

    return () => {
      if (bindingRef.current) {
        bindingRef.current.destroy();
        bindingRef.current = null;
      }
      provider.destroy();
      providerRef.current = null;
      doc.destroy();
      docRef.current = null;
      setIsSynced(false);
      setProviderStatus("disconnected");
    };
  }, [roomId]);

  useEffect(() => {
    const doc = docRef.current;
    const provider = providerRef.current;
    if (!roomId || !editor || !doc || !provider) {
      return;
    }

    const expectedFile = LANGUAGE_FILES[language];

    const attachBinding = () => {
      if (bindingRef.current) {
        bindingRef.current.destroy();
        bindingRef.current = null;
      }

      const model = editor.getModel();
      if (!model) {
        return;
      }

      if (
        expectedFile &&
        !model.uri.path.endsWith(`/${expectedFile}`) &&
        model.uri.path !== `/${expectedFile}` &&
        model.uri.path !== expectedFile
      ) {
        return;
      }

      const yText = doc.getText(`monaco:${language}`);
      bindingRef.current = new MonacoBinding(
        yText,
        model,
        new Set([editor]),
        provider.awareness,
      );
    };

    attachBinding();
    const modelListener = editor.onDidChangeModel(() => {
      attachBinding();
    });

    return () => {
      modelListener.dispose();
      if (bindingRef.current) {
        bindingRef.current.destroy();
        bindingRef.current = null;
      }
    };
  }, [roomId, editor, language]);

  useEffect(() => {
    if (providerRef.current && currentUser) {
      providerRef.current.awareness.setLocalStateField("user", {
        name: currentUser.username,
        color: currentUser.color,
        colorLight: `${currentUser.color}33`,
      });
    }
  }, [currentUser]);

  const getDoc = useCallback(() => docRef.current, []);

  return {
    isSynced,
    providerStatus,
    getDoc,
  };
}