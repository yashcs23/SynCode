import React, { useState } from 'react';
import {
  Terminal,
  Keyboard,
  Info,
  ChevronDown,
  ChevronUp,
  Trash2,
  Clock,
  HardDrive,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
} from 'lucide-react';
import { Button } from './ui/Button.js';
import type { RunCodeResponse } from '../types.js';

interface BottomPanelProps {
  runResult: RunCodeResponse | null;
  isRunning: boolean;
  stdin: string;
  onStdinChange: (val: string) => void;
  onClearOutput: () => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onOpenRunnerSettings: () => void;
}

export const BottomPanel: React.FC<BottomPanelProps> = ({
  runResult,
  isRunning,
  stdin,
  onStdinChange,
  onClearOutput,
  isExpanded,
  onToggleExpand,
  onOpenRunnerSettings,
}) => {
  const [activeTab, setActiveTab] = useState<'output' | 'stdin' | 'info'>('output');

  if (!isExpanded) {
    return (
      <div className="room-bottom-panel room-bottom-panel--collapsed select-none">
        <div className="room-bottom-panel__header">
          <button
            type="button"
            onClick={() => {
              onToggleExpand();
              setActiveTab('output');
            }}
            className="room-panel-tab"
            style={{ color: 'var(--text)' }}
          >
            <Terminal size={13} style={{ color: 'var(--accent)' }} />
            <span>Terminal & Output</span>
            {runResult ? (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: 4,
                  background: runResult.success
                    ? 'color-mix(in srgb, var(--success) 15%, transparent)'
                    : 'color-mix(in srgb, var(--error) 15%, transparent)',
                  color: runResult.success ? 'var(--success)' : 'var(--error)',
                }}
              >
                {runResult.status.description}
              </span>
            ) : null}
            {isRunning ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--warning)' }}>
                <Loader2 size={11} className="animate-spin" />
                <span>Running...</span>
              </span>
            ) : null}
          </button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleExpand}
            title="Expand bottom panel"
            style={{ width: 26, height: 26 }}
          >
            <ChevronUp size={15} />
          </Button>
        </div>
      </div>
    );
  }

  const getStatusBadge = () => {
    if (isRunning) {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '3px 9px',
            borderRadius: 5,
            background: 'color-mix(in srgb, var(--warning) 14%, transparent)',
            border: '1px solid color-mix(in srgb, var(--warning) 35%, transparent)',
            color: 'var(--warning)',
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          <Loader2 size={12} className="animate-spin" />
          <span>Executing...</span>
        </span>
      );
    }

    if (!runResult) {
      return (
        <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>
          Ready (Run or Ctrl+Enter)
        </span>
      );
    }

    if (runResult.success) {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '2px 8px',
            borderRadius: 5,
            background: 'color-mix(in srgb, var(--success) 14%, transparent)',
            border: '1px solid color-mix(in srgb, var(--success) 35%, transparent)',
            color: 'var(--success)',
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={13} />
          <span>{runResult.status.description}</span>
        </span>
      );
    }

    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          padding: '2px 8px',
          borderRadius: 5,
          background: 'color-mix(in srgb, var(--error) 14%, transparent)',
          border: '1px solid color-mix(in srgb, var(--error) 35%, transparent)',
          color: 'var(--error)',
          fontSize: 11,
          fontWeight: 600,
        }}
      >
        <XCircle size={13} />
        <span>{runResult.status.description || 'Execution Error'}</span>
      </span>
    );
  };

  return (
    <div className="room-bottom-panel select-none">
      {/* Header Tabs */}
      <div className="room-bottom-panel__header">
        <div className="room-panel-tabs">
          <button
            type="button"
            onClick={() => setActiveTab('output')}
            className={`room-panel-tab${activeTab === 'output' ? ' room-panel-tab--active' : ''}`}
          >
            <Terminal size={13} />
            <span>Output</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('stdin')}
            className={`room-panel-tab${activeTab === 'stdin' ? ' room-panel-tab--active' : ''}`}
          >
            <Keyboard size={13} />
            <span>Standard Input (stdin)</span>
            {stdin.trim().length > 0 ? (
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: 'var(--accent)',
                }}
              />
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`room-panel-tab${activeTab === 'info' ? ' room-panel-tab--active' : ''}`}
          >
            <Info size={13} />
            <span>Runner Info</span>
          </button>
        </div>

        {/* Right tools */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {getStatusBadge()}

          {runResult ? (
            <div
              className="hidden sm:flex items-center gap-3"
              style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}
            >
              {runResult.time ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={11} />
                  <span>{runResult.time}s</span>
                </span>
              ) : null}
              {runResult.memory ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <HardDrive size={11} />
                  <span>{(runResult.memory / 1024).toFixed(2)} MB</span>
                </span>
              ) : null}
            </div>
          ) : null}

          {runResult ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClearOutput}
              title="Clear Output"
              style={{ width: 26, height: 26 }}
            >
              <Trash2 size={13} />
            </Button>
          ) : null}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleExpand}
            title="Collapse Panel"
            style={{ width: 26, height: 26 }}
          >
            <ChevronDown size={15} />
          </Button>
        </div>
      </div>

      {/* Panel Body */}
      <div className="room-bottom-panel__body select-text">
        {activeTab === 'output' && (
          <div className="h-full" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
            {isRunning ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--muted)' }}>
                <Loader2 size={15} className="animate-spin" style={{ color: 'var(--accent)' }} />
                <span>Running code through sandbox runner...</span>
              </div>
            ) : null}

            {!isRunning && !runResult ? (
              <div
                className="flex flex-col items-center justify-center text-center py-6 select-none"
                style={{ color: 'var(--muted)' }}
              >
                <Terminal size={26} style={{ opacity: 0.35, marginBottom: 8 }} />
                <p style={{ margin: 0 }}>Click Run or press Ctrl+Enter to execute code.</p>
                <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--subtle)' }}>
                  Stdout, stderr, compiler output, and execution timing appear here.
                </p>
              </div>
            ) : null}

            {!isRunning && runResult ? (
              <div style={{ display: 'grid', gap: 10 }}>
                {runResult.stdout ? (
                  <div>
                    <div
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.07em',
                        color: 'var(--muted)',
                        marginBottom: 4,
                      }}
                    >
                      Standard Output (stdout)
                    </div>
                    <pre className="room-output-pre">{runResult.stdout}</pre>
                  </div>
                ) : null}

                {runResult.stderr ? (
                  <div>
                    <div
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.07em',
                        color: 'var(--error)',
                        marginBottom: 4,
                      }}
                    >
                      Standard Error (stderr)
                    </div>
                    <pre className="room-output-pre room-output-pre--err">
                      {runResult.stderr}
                    </pre>
                  </div>
                ) : null}

                {runResult.compile_output ? (
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 10,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.07em',
                        color: 'var(--warning)',
                        marginBottom: 4,
                      }}
                    >
                      <AlertTriangle size={12} />
                      <span>Compilation Output</span>
                    </div>
                    <pre className="room-output-pre room-output-pre--warn">
                      {runResult.compile_output}
                    </pre>
                  </div>
                ) : null}

                {runResult.error ? (
                  <div className="room-output-pre room-output-pre--err">
                    <div style={{ fontWeight: 700 }}>{runResult.error}</div>
                    {runResult.details ? (
                      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>
                        {runResult.details}
                      </div>
                    ) : null}
                    <div
                      style={{
                        marginTop: 10,
                        paddingTop: 8,
                        borderTop: '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        {runResult.runnerInfo?.isCustomVm
                          ? `Runner: ${runResult.runnerInfo.name} (${runResult.runnerInfo.url})`
                          : 'Experiencing public queue delays?'}
                      </span>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={onOpenRunnerSettings}
                      >
                        {runResult.runnerInfo?.isCustomVm
                          ? 'Configure VM Settings'
                          : 'Connect Your VM'}
                      </Button>
                    </div>
                  </div>
                ) : null}

                {!runResult.stdout &&
                !runResult.stderr &&
                !runResult.compile_output &&
                !runResult.error ? (
                  <div style={{ color: 'var(--muted)', fontStyle: 'italic' }}>
                    Program executed successfully with no output.
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        )}

        {activeTab === 'stdin' && (
          <div className="h-full flex flex-col" style={{ gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                Passed directly to standard input (stdin) on every Run:
              </span>
              {stdin ? (
                <button
                  type="button"
                  onClick={() => onStdinChange('')}
                  style={{
                    border: 0,
                    background: 'transparent',
                    color: 'var(--muted)',
                    fontSize: 11,
                    cursor: 'pointer',
                  }}
                >
                  Clear stdin
                </button>
              ) : null}
            </div>
            <textarea
              value={stdin}
              onChange={(e) => onStdinChange(e.target.value)}
              placeholder={'42\nAlice\n1 2 3 4 5'}
              className="field__textarea"
              style={{ flex: 1, minHeight: 120, fontFamily: 'var(--font-mono)', fontSize: 12 }}
            />
          </div>
        )}

        {activeTab === 'info' && (
          <div style={{ display: 'grid', gap: 10, color: 'var(--text-secondary)' }}>
            <div
              style={{
                padding: 12,
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border)',
                background: 'var(--surface)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  marginBottom: 4,
                }}
              >
                <strong style={{ fontSize: 12, color: 'var(--text)' }}>
                  Isolated Judge0 & Custom VM Execution
                </strong>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenRunnerSettings}
                >
                  Configure Runner
                </Button>
              </div>
              <p style={{ margin: 0, fontSize: 11, color: 'var(--muted)', lineHeight: 1.55 }}>
                Code never runs directly on the web server. Runs execute inside isolated Judge0
                containers (public CE queue or your dedicated self-hosted VM runner).
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
