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
  const [aiEnabled, setAiEnabled] = useState(true);
  const [aiProvider, setAiProvider] = useState<'ollama' | 'openai'>('openai');
  const [aiEndpoint, setAiEndpoint] = useState('http://127.0.0.1:1234');
  const [aiModel, setAiModel] = useState('qwen/qwen3-vl-8b');
  const [aiPrompt, setAiPrompt] = useState('');

  // Scanning State
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<any>(null);
  const [error, setError] = useState('');

  // Models list state
  const [modelsList, setModelsList] = useState<string[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState('');
  const [isInitialLoaded, setIsInitialLoaded] = useState(false);

  // Function to fetch models dynamically
  const fetchModels = async (provider: 'ollama' | 'openai', endpoint: string) => {
    if (!endpoint) return;
    setIsLoadingModels(true);
    setModelsError('');
    try {
      const res = await fetch('/api/ai/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, endpoint })
      });
      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || `HTTP error ${res.status}`);
      }
      const data = await res.json();
      setModelsList(data.models || []);
    } catch (err: any) {
      console.error('Error fetching models:', err);
      setModelsError(err.message || 'Connection failed');
      setModelsList([]);
    } finally {
      setIsLoadingModels(false);
    }
  };

  // Load configuration on mount
  useEffect(() => {
    const savedScanDir = localStorage.getItem('lfb_scanDir');
    if (savedScanDir) setScanDir(savedScanDir);

    const savedAiEnabled = localStorage.getItem('lfb_aiEnabled');
    let activeEnabled = true;
    if (savedAiEnabled !== null) {
      activeEnabled = savedAiEnabled === 'true';
      setAiEnabled(activeEnabled);
    } else {
      setAiEnabled(true);
    }

    const savedAiProvider = localStorage.getItem('lfb_aiProvider');
    let activeProvider: 'ollama' | 'openai' = 'openai';
    if (savedAiProvider) {
      activeProvider = savedAiProvider as 'ollama' | 'openai';
      setAiProvider(activeProvider);
    } else {
      setAiProvider('openai');
    }

    const savedAiEndpoint = localStorage.getItem('lfb_aiEndpoint');
    let activeEndpoint = 'http://127.0.0.1:1234';
    if (savedAiEndpoint) {
      activeEndpoint = savedAiEndpoint;
      setAiEndpoint(activeEndpoint);
    } else {
      setAiEndpoint('http://127.0.0.1:1234');
    }

    const savedAiModel = localStorage.getItem('lfb_aiModel');
    if (savedAiModel) {
      setAiModel(savedAiModel);
    } else {
      setAiModel('qwen/qwen3-vl-8b');
    }

    const savedAiPrompt = localStorage.getItem('lfb_aiPrompt');
    if (savedAiPrompt) setAiPrompt(savedAiPrompt);

    setIsInitialLoaded(true);

    // Initial fetch of models
    fetchModels(activeProvider, activeEndpoint);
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
            <div className="scan-progress-grid" style={{
              gridTemplateColumns: (scanResult.rawFilesFound && scanResult.rawFilesFound > 0) ? 'repeat(3, 1fr)' : 'repeat(4, 1fr)',
              gap: '1rem 1.5rem'
            }}>
              <div className="progress-stat">
                <span className="progress-stat-label">ZIPs Found</span>
                <span className="progress-stat-value">{scanResult.zipFilesFound}</span>
              </div>
              <div className="progress-stat">
                <span className="progress-stat-label">ZIPs Processed</span>
                <span className="progress-stat-value">{scanResult.zipFilesProcessed}</span>
              </div>

              {scanResult.rawFilesFound !== undefined && scanResult.rawFilesFound > 0 && (
                <>
                  <div className="progress-stat">
                    <span className="progress-stat-label">Raw Files Found</span>
                    <span className="progress-stat-value">{scanResult.rawFilesFound}</span>
                  </div>
                  <div className="progress-stat">
                    <span className="progress-stat-label">Raw Processed</span>
                    <span className="progress-stat-value">{scanResult.rawFilesProcessed}</span>
                  </div>
                </>
              )}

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
                      const newProvider = e.target.value as 'ollama' | 'openai';
                      setAiProvider(newProvider);
                      let newEndpoint = '';
                      let newModel = '';
                      if (newProvider === 'ollama') {
                        newEndpoint = 'http://localhost:11434';
                        newModel = 'llava';
                      } else {
                        newEndpoint = 'http://127.0.0.1:1234';
                        newModel = 'qwen/qwen3-vl-8b';
                      }
                      setAiEndpoint(newEndpoint);
                      setAiModel(newModel);
                      fetchModels(newProvider, newEndpoint);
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
                    onBlur={() => fetchModels(aiProvider, aiEndpoint)}
                    disabled={isScanning}
                  />
                </div>
              </div>

              <div className="settings-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                  <label style={{ margin: 0 }}>Model Name</label>
                  <button
                    type="button"
                    onClick={() => fetchModels(aiProvider, aiEndpoint)}
                    disabled={isLoadingModels || isScanning}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-blue)',
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      padding: '0.2rem 0.5rem',
                      borderRadius: '4px',
                      backgroundColor: 'rgba(0, 242, 254, 0.05)',
                      transition: 'background 0.2s',
                    }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(0, 242, 254, 0.12)'}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = 'rgba(0, 242, 254, 0.05)'}
                  >
                    {isLoadingModels ? (
                      <>
                        <span className="spinner" style={{
                          display: 'inline-block',
                          width: '10px',
                          height: '10px',
                          border: '1px solid rgba(0, 242, 254, 0.2)',
                          borderTopColor: 'var(--accent-blue)',
                          borderRadius: '50%',
                          animation: 'fadeIn 1s linear infinite'
                        }}></span>
                        Loading...
                      </>
                    ) : (
                      '🔄 Fetch Models'
                    )}
                  </button>
                </div>

                {modelsList.length > 0 ? (
                  <select
                    value={aiModel}
                    onChange={e => setAiModel(e.target.value)}
                    disabled={isScanning || isLoadingModels}
                    style={{
                      width: '100%',
                      padding: '0.75rem 1rem',
                      backgroundColor: 'var(--bg-input)',
                      border: '1px solid var(--border-color)',
                      borderRadius: 'var(--radius-sm)',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      transition: 'border-color var(--transition-fast)'
                    }}
                  >
                    {modelsList.map(model => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <input
                      type="text"
                      placeholder="Input the name of your loaded model"
                      value={aiModel}
                      onChange={e => setAiModel(e.target.value)}
                      disabled={isScanning || isLoadingModels}
                    />
                    {modelsError && (
                      <span style={{ fontSize: '0.75rem', color: 'var(--accent-pink)' }}>
                        Could not fetch models automatically ({modelsError}). Please input name manually.
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="settings-group">
                <label>Custom AI Instructions (System Context)</label>
                <textarea
                  placeholder={`Describe your collection so the AI understands what it's looking at. This is sent as a system message before every analysis — the structured JSON task always runs regardless.\n\nExample:\nThese files are SVG/PNG designs for laser cutters (Glowforge, xTool, Silhouette). They are flat line-art cut paths for wood, acrylic, or paper. Common types include: shelves, tea light holders, seasonal decorations, animals, fairy houses, signs, and wall art. Describe the finished, assembled piece — be concrete and visual, not generic.`}
                  value={aiPrompt}
                  onChange={e => setAiPrompt(e.target.value)}
                  disabled={isScanning}
                  style={{ height: '130px', resize: 'vertical', fontSize: '0.85rem', lineHeight: '1.5' }}
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  💡 Leave blank to use the built-in laser-cut library context. Your instructions replace the <em>system role</em> only — the file analysis prompt always runs.
                </span>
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
