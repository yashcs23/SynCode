import React, { useState, useEffect } from 'react';
import {
  Server,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Terminal,
  Copy,
  Check,
  Cpu,
} from 'lucide-react';
import { Button } from './ui/Button.js';
import { Badge } from './ui/Surface.js';
import { apiUrl } from '../lib/config.js';

interface RunnerSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  runnerUrl: string;
  runnerKey: string;
  onSave: (url: string, key: string) => void;
}

export const RunnerSettingsModal: React.FC<RunnerSettingsModalProps> = ({
  isOpen,
  onClose,
  runnerUrl,
  runnerKey,
  onSave,
}) => {
  const [url, setUrl] = useState(runnerUrl);
  const [key, setKey] = useState(runnerKey);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    setUrl(runnerUrl);
    setKey(runnerKey);
  }, [runnerUrl, runnerKey, isOpen]);

  if (!isOpen) return null;

  const handleTestConnection = async () => {
    if (!url.trim()) {
      setTestResult({ ok: false, message: 'Please enter your VM URL or IP address.' });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    try {
      const res = await fetch(apiUrl('/api/test-runner'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), apiKey: key.trim() }),
      });
      const data = await res.json();
      setTestResult({ ok: data.ok, message: data.message });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setTestResult({ ok: false, message: `Could not reach server: ${msg}` });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(url.trim(), key.trim());
    onClose();
  };

  const handleResetDefault = () => {
    setUrl('');
    setKey('');
    setTestResult(null);
    onSave('', '');
    onClose();
  };

  const dockerQuickStart = `# 1. Run on your VM (Ubuntu/Debian/Linux):
git clone https://github.com/judge0/judge0.git
cd judge0
docker compose up -d db redis
sleep 5
docker compose up -d server workers

# 2. Ensure inbound TCP port 2358 is open in your firewall`;

  const copyDockerCmd = () => {
    navigator.clipboard.writeText(dockerQuickStart);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 2000);
  };

  return (
    <div className="syncode-modal-backdrop" role="dialog" aria-modal="true" aria-label="Execution Runner Settings">
      <div className="syncode-modal" style={{ width: 'min(540px, 100%)' }}>
        <div className="syncode-modal__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Server size={17} style={{ color: 'var(--accent)' }} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h3>Execution Runner Settings</h3>
                <Badge tone="accent">Connect VM</Badge>
              </div>
            </div>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose}>
            <X size={16} />
          </Button>
        </div>

        <form onSubmit={handleSave}>
          <div className="syncode-modal__body">
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                padding: 12,
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border)',
                background: 'var(--bg-raised)',
                fontSize: 12,
                color: 'var(--text-secondary)',
              }}
            >
              <Cpu size={16} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ color: 'var(--text)' }}>Dedicated VM execution</strong>
                <p style={{ margin: '3px 0 0', fontSize: 11, color: 'var(--muted)', lineHeight: 1.5 }}>
                  Connect your own self-hosted Judge0 VM for fast local runs without public queue
                  wait times. Leave empty to use the default public CE queue.
                </p>
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="runner-url">
                VM Endpoint URL
              </label>
              <input
                id="runner-url"
                className="field__input"
                type="text"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setTestResult(null);
                }}
                placeholder="http://YOUR_VM_IP:2358"
                style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="runner-key">
                Auth Token / RapidAPI Key (Optional)
              </label>
              <input
                id="runner-key"
                className="field__input"
                type="password"
                value={key}
                onChange={(e) => {
                  setKey(e.target.value);
                  setTestResult(null);
                }}
                placeholder="Optional X-Auth-Token or RapidAPI key"
                style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleTestConnection}
                disabled={isTesting || !url.trim()}
              >
                {isTesting ? <Loader2 size={13} className="animate-spin" /> : <Server size={13} />}
                <span>{isTesting ? 'Testing VM...' : 'Test VM Connection'}</span>
              </Button>

              {testResult ? (
                <div
                  className={
                    testResult.ok
                      ? 'form-message form-message--success'
                      : 'form-message form-message--error'
                  }
                  style={{ flex: 1, padding: '6px 10px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  {testResult.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  <span>{testResult.message}</span>
                </div>
              ) : null}
            </div>

            <div
              style={{
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-raised)',
                padding: 12,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 11,
                    fontWeight: 600,
                    color: 'var(--text)',
                  }}
                >
                  <Terminal size={13} style={{ color: 'var(--accent)' }} />
                  Quick VM Setup (Docker)
                </span>
                <button
                  type="button"
                  onClick={copyDockerCmd}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    border: 0,
                    background: 'transparent',
                    color: 'var(--muted)',
                    fontSize: 11,
                    cursor: 'pointer',
                  }}
                >
                  {copiedCmd ? <Check size={12} style={{ color: 'var(--success)' }} /> : <Copy size={12} />}
                  <span>{copiedCmd ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: 10,
                  borderRadius: 6,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10.5,
                  color: 'var(--text-secondary)',
                  overflowX: 'auto',
                }}
              >
                {dockerQuickStart}
              </pre>
            </div>
          </div>

          <div className="syncode-modal__footer" style={{ justifyContent: 'space-between' }}>
            <Button type="button" variant="ghost" size="sm" onClick={handleResetDefault}>
              Reset to Public Server
            </Button>

            <div style={{ display: 'flex', gap: 8 }}>
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Save & Use Runner
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
