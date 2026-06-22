'use client';

import React, { useState, useEffect } from 'react';

interface AIConfig {
  enabled: boolean;
  provider: 'ollama' | 'openai';
  endpoint: string;
  model: string;
  prompt: string;
}

interface SettingsPanelProps {
  onClose: () => void;
  onScanComplete: () => void;
}

export default function SettingsPanel({ onClose, onScanComplete }: SettingsPanelProps) {
  const [scanDir, setScanDir] = useState('b:\\repo\\zips_to_scan');
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiProvider, setAiProvider] = useState<'ollama' | 'openai'>('ollama');
  const [aiEndpoint, setAiEndpoint] = useState('http://localhost:11434');
  const [aiModel, setAiModel] = useState('llava');
  const [aiPrompt, setAiPrompt] = useState('');

  // Scanning State
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<any>(null);
  const [error, setError] = useState('');

  // Load configuration on mount
  useEffect(() => {
    const savedScanDir = localStorage.getItem('lfb_scanDir');
    if (savedScanDir) setScanDir(savedScanDir);

    const savedAiEnabled = localStorage.getItem('lfb_aiEnabled');
    if (savedAiEnabled) setAiEnabled(savedAiEnabled === 'true');

    const savedAiProvider = localStorage.getItem('lfb_aiProvider');
    if (savedAiProvider) setAiProvider(savedAiProvider as 'ollama' | 'openai');

    const savedAiEndpoint = localStorage.getItem('lfb_aiEndpoint');
    if (savedAiEndpoint) setAiEndpoint(savedAiEndpoint);

    const savedAiModel = localStorage.getItem('lfb_aiModel');
    if (savedAiModel) setAiModel(savedAiModel);

    const savedAiPrompt = localStorage.getItem('lfb_aiPrompt');
    if (savedAiPrompt) setAiPrompt(savedAiPrompt);
  }, []);

  // Save config on change
  const saveConfig = () => {
    localStorage.setItem('lfb_scanDir', scanDir);
    localStorage.setItem('lfb_aiEnabled', String(aiEnabled));
    localStorage.setItem('lfb_aiProvider', aiProvider);
    localStorage.setItem('lfb_aiEndpoint', aiEndpoint);
    localStorage.setItem('lfb_aiModel', aiModel);
    localStorage.setItem('lfb_aiPrompt', aiPrompt);
  };

  const handleStartScan = async () => {
    setIsScanning(true);
    setScanResult(null);
    setError('');
    saveConfig();

    const aiConfig: AIConfig = {
      enabled: aiEnabled,
      provider: aiProvider,
      endpoint: aiEndpoint,
      model: aiModel,
      prompt: aiPrompt
    };

    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scanDir,
          aiConfig
        })
      });

      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || 'Failed to complete folder scan.');
      }

      const result = await res.json();
      setScanResult(result);
      if (result.errors && result.errors.length > 0) {
        setError(result.errors.join(' | '));
      }
      onScanComplete();
    } catch (err: any) {
      setError(err.message || 'An error occurred during scan.');
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content settings-content" onClick={e => e.stopPropagation()}>
        <button className="modal-close-btn" onClick={onClose} aria-label="Close">
          &times;
        </button>

        <h2 className="settings-title">Indexer & Local AI Settings</h2>

        {error && (
          <div style={{ color: 'var(--accent-pink)', marginBottom: '1.5rem', fontSize: '0.95rem', fontWeight: 600 }}>
            Error/Warning: {error}
          </div>
        )}

        {isScanning && (
          <div className="scan-progress-panel">
            <div className="scan-progress-title">
              <span className="spinner" style={{
                display: 'inline-block',
                width: '16px',
                height: '16px',
                border: '2px solid rgba(16, 185, 129, 0.2)',
                borderTopColor: 'var(--accent-green)',
                borderRadius: '50%',
                animation: 'fadeIn 1s linear infinite'
              }}></span>
              Scan in Progress...
            </div>
            <p style={{ fontSize: '0.9rem', opacity: 0.8 }}>
              Reading ZIP archives, extracting files, and checking for duplicates. This may take a minute if AI features are enabled.
            </p>
          </div>
        )}

        {scanResult && (
          <div className="scan-progress-panel" style={{ backgroundColor: 'rgba(0, 242, 254, 0.05)', borderColor: 'rgba(0, 242, 254, 0.2)', color: 'var(--accent-blue)' }}>
            <div className="scan-progress-title" style={{ color: 'var(--accent-blue)' }}>
              Scan Completed Successfully!
            </div>
            <div className="scan-progress-grid">
              <div className="progress-stat">
                <span className="progress-stat-label">ZIPs Found</span>
                <span className="progress-stat-value">{scanResult.zipFilesFound}</span>
              </div>
              <div className="progress-stat">
                <span className="progress-stat-label">ZIPs Processed</span>
                <span className="progress-stat-value">{scanResult.zipFilesProcessed}</span>
              </div>
              <div className="progress-stat">
                <span className="progress-stat-label">New Designs</span>
                <span className="progress-stat-value">{scanResult.assetsImported}</span>
              </div>
              <div className="progress-stat">
                <span className="progress-stat-label">Duplicates Skipped</span>
                <span className="progress-stat-value">{scanResult.duplicatesSkipped}</span>
              </div>
            </div>
          </div>
        )}

        <div className="settings-grid">
          <div className="settings-group">
            <label>Local Scan Directory Path</label>
            <input
              type="text"
              placeholder="e.g. C:\Users\Username\Documents\laser_zips"
              value={scanDir}
              onChange={e => setScanDir(e.target.value)}
              disabled={isScanning}
            />
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Must be a valid absolute directory on your system containing `.zip` files.
            </span>
          </div>

          <hr style={{ border: '0', borderTop: '1px solid var(--border-color)', margin: '0.5rem 0' }} />

          <div className="settings-checkbox-row">
            <input
              type="checkbox"
              id="ai-enabled"
              checked={aiEnabled}
              onChange={e => setAiEnabled(e.target.checked)}
              disabled={isScanning}
            />
            <label htmlFor="ai-enabled" style={{ fontWeight: 600 }}>Enable Local AI Image Identification & Text Description</label>
          </div>

          {aiEnabled && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '0.5rem', animation: 'fadeIn 0.2s ease-out' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="settings-group">
                  <label>Local AI Protocol Provider</label>
                  <select
                    value={aiProvider}
                    onChange={e => {
                      setAiProvider(e.target.value as 'ollama' | 'openai');
                      if (e.target.value === 'ollama') {
                        setAiEndpoint('http://localhost:11434');
                        setAiModel('llava');
                      } else {
                        setAiEndpoint('http://localhost:1234');
                        setAiModel('local-model');
                      }
                    }}
                    disabled={isScanning}
                  >
                    <option value="ollama">Ollama API (Local)</option>
                    <option value="openai">OpenAI-Compatible Local API (LM Studio, llama.cpp, etc.)</option>
                  </select>
                </div>
                <div className="settings-group">
                  <label>AI API Endpoint URL</label>
                  <input
                    type="text"
                    value={aiEndpoint}
                    onChange={e => setAiEndpoint(e.target.value)}
                    disabled={isScanning}
                  />
                </div>
              </div>

              <div className="settings-group">
                <label>Model Name (e.g. llava, llama3-vision)</label>
                <input
                  type="text"
                  placeholder="Input the name of your loaded model"
                  value={aiModel}
                  onChange={e => setAiModel(e.target.value)}
                  disabled={isScanning}
                />
              </div>

              <div className="settings-group">
                <label>Custom System Prompt / Instructions (Optional)</label>
                <textarea
                  placeholder="Customize prompt instructions. Leave blank to use default system instructions."
                  value={aiPrompt}
                  onChange={e => setAiPrompt(e.target.value)}
                  disabled={isScanning}
                  style={{ height: '80px', resize: 'none' }}
                />
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1.5rem' }}>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={isScanning}>
            Close Settings
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={handleStartScan}
            disabled={isScanning || !scanDir}
            style={{ minWidth: '150px' }}
          >
            {isScanning ? 'Processing...' : 'Save & Scan Now'}
          </button>
        </div>
      </div>
    </div>
  );
}
