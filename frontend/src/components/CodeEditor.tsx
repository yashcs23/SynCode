import React, { useRef } from 'react';
import Editor from '@monaco-editor/react';
import type { OnMount } from '@monaco-editor/react';
import type { editor as MonacoEditorType } from 'monaco-editor';
import { Code2 } from 'lucide-react';
import { useTheme } from '../providers/themeContext.js';
import { SUPPORTED_LANGUAGES } from '../types.js';
import type { SupportedLanguage } from '../types.js';

interface CodeEditorProps {
  roomId?: string;
  language: SupportedLanguage;
  onMount: (editor: MonacoEditorType.IStandaloneCodeEditor, monaco: unknown) => void;
  onRunCode: () => void;
  fontSize?: number;
  tabSize?: number;
  lineNumbers?: boolean;
}

const FILE_NAMES: Record<SupportedLanguage, string> = {
  javascript: 'index.js',
  python: 'main.py',
  cpp: 'main.cpp',
  java: 'Main.java',
};

export const CodeEditor: React.FC<CodeEditorProps> = ({
  roomId,
  language,
  onMount,
  onRunCode,
  fontSize = 14,
  tabSize = 2,
  lineNumbers = true,
}) => {
  const { theme } = useTheme();
  const editorRef = useRef<MonacoEditorType.IStandaloneCodeEditor | null>(null);

  const currentLang =
    SUPPORTED_LANGUAGES.find((l) => l.id === language) || SUPPORTED_LANGUAGES[0];
  const fileName = FILE_NAMES[language] || 'code.txt';
  const modelPath = roomId ? `${roomId}/${fileName}` : fileName;

  const handleEditorDidMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRunCode();
    });

    onMount(editor, monaco);
  };

  return (
    <div className="room-editor-pane">
      {/* Editor Tab Bar */}
      <div className="room-editor-tabs select-none">
        <div className="room-editor-tab">
          <Code2 size={13} style={{ color: 'var(--accent)' }} />
          <span>{fileName}</span>
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              color: 'var(--accent)',
              marginLeft: 2,
            }}
          >
            {currentLang.iconName}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            color: 'var(--muted)',
          }}
        >
          <span className="hidden sm:inline">UTF-8</span>
          <span className="hidden sm:inline">Tab Size: {tabSize}</span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: 5,
              border: '1px solid var(--border)',
              background: 'var(--surface)',
              color: 'var(--text-secondary)',
            }}
          >
            {currentLang.name}
          </span>
        </div>
      </div>

      {/* Monaco Container */}
      <div className="flex-1 relative w-full h-full">
        <Editor
          height="100%"
          path={modelPath}
          language={currentLang.monacoLang}
          theme={theme === 'light' ? 'vs' : 'vs-dark'}
          onMount={handleEditorDidMount}
          options={{
            fontSize,
            fontFamily: "'JetBrains Mono', 'Fira Code', Menlo, Monaco, monospace",
            fontLigatures: true,
            tabSize,
            insertSpaces: true,
            minimap: { enabled: true, maxColumn: 80 },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            lineNumbers: lineNumbers ? 'on' : 'off',
            lineDecorationsWidth: 10,
            lineNumbersMinChars: 3,
            renderWhitespace: 'selection',
            bracketPairColorization: { enabled: true },
            cursorBlinking: 'smooth',
            cursorSmoothCaretAnimation: 'on',
            smoothScrolling: true,
            formatOnPaste: true,
            padding: { top: 12, bottom: 12 },
          }}
          loading={
            <div
              className="flex items-center justify-center h-full gap-2 text-sm font-mono"
              style={{ background: 'var(--bg)', color: 'var(--muted)' }}
            >
              <span
                className="w-4 h-4 border-2 border-t-transparent rounded-full animate-spin"
                style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }}
              />
              <span>Loading Monaco Editor...</span>
            </div>
          }
        />
      </div>
    </div>
  );
};
