'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import InlineSVG from './InlineSVG';

interface Asset {
  id: string;
  fileName: string;
  fileHash: string;
  originalZip: string;
  filePath: string;
  webPath: string;
  description: string | null;
  category: string;
  tags: string;
  createdAt: string;
}

interface AssetDetailModalProps {
  asset: Asset;
  onClose: () => void;
  onUpdate: (updated: Asset) => void;
  onDelete: (id: string) => void;
  /** Known categories from DB, used as combobox suggestions */
  categories?: string[];
}


type PreviewBg = 'dark' | 'light' | 'grid';
type StrokeColor = 'laser' | 'white' | 'black' | 'blue';

const STROKE_COLORS: Record<StrokeColor, string> = {
  laser: '#ff3366',
  white: '#ffffff',
  black: '#111111',
  blue: '#00f2fe',
};

const STROKE_LABELS: Record<StrokeColor, string> = {
  laser: '🔴 Laser',
  white: '⬜ White',
  black: '⬛ Black',
  blue: '🔵 Blue',
};

export default function AssetDetailModal({
  asset,
  onClose,
  onUpdate,
  onDelete,
  categories = []
}: AssetDetailModalProps) {
  const [fileName, setFileName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('other');
  const [tags, setTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [isFullPreview, setIsFullPreview] = useState(false);

  // Preview appearance
  const [previewBg, setPreviewBg] = useState<PreviewBg>('dark');
  const [strokeColor, setStrokeColor] = useState<StrokeColor>('laser');

  // Zoom & Pan
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  // Keep latest scale in ref so the wheel handler (attached imperatively) can read it
  const scaleRef = useRef(scale);
  useEffect(() => { scaleRef.current = scale; }, [scale]);

  // Callback ref — re-runs whenever the attached DOM node changes (e.g., full-screen toggle)
  const previewContainerRef = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = node.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const newScale = Math.min(Math.max(scaleRef.current * zoomFactor, 0.25), 10);
      const scaleDelta = newScale / scaleRef.current;
      setScale(newScale);
      setPan(prev => ({
        x: mouseX - scaleDelta * (mouseX - prev.x),
        y: mouseY - scaleDelta * (mouseY - prev.y),
      }));
    };
    node.addEventListener('wheel', handleWheel, { passive: false });
    // Note: no cleanup needed here since it's torn down when the node unmounts
  }, []);

  // Kept for compatibility — actual wheel is handled by the imperative listener
  const handleWheel = useCallback((_e: React.WheelEvent<HTMLDivElement>) => {}, []);

  const fileExt = asset.fileName.substring(asset.fileName.lastIndexOf('.'));
  const isSvg = asset.webPath.toLowerCase().endsWith('.svg');

  useEffect(() => {
    const baseName = asset.fileName.substring(0, asset.fileName.lastIndexOf('.'));
    setFileName(baseName);
    setDescription(asset.description || '');
    setCategory(asset.category);
    setTags(asset.tags ? asset.tags.split(',').filter(Boolean) : []);
    setError('');
    resetView();
  }, [asset.id]);

  // Close on ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFullPreview) setIsFullPreview(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullPreview, onClose]);

  const resetView = () => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  };



  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const handleZoomIn = () => {
    setScale(s => {
      const ns = Math.min(s * 1.3, 10);
      return ns;
    });
  };
  const handleZoomOut = () => {
    setScale(s => {
      const ns = Math.max(s / 1.3, 0.25);
      return ns;
    });
  };

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(asset.filePath);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  };

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && newTag.trim()) {
      e.preventDefault();
      const cleaned = newTag.trim().toLowerCase().replace(/,/g, '');
      if (cleaned && !tags.includes(cleaned)) {
        setTags([...tags, cleaned]);
      }
      setNewTag('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter(t => t !== tagToRemove));
  };

  const handleSave = async () => {
    setIsSaving(true);
    setError('');

    const cleanedName = fileName.trim().replace(/[^a-zA-Z0-9_\-\s]/g, '').replace(/\s+/g, '-');
    const finalFileName = `${cleanedName}${fileExt}`;

    try {
      const res = await fetch('/api/assets', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: asset.id,
          fileName: finalFileName,
          description,
          category,
          tags: tags.join(',')
        })
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to update asset.');
      }

      const updatedAsset = await res.json();
      onUpdate(updatedAsset);
      onClose();
    } catch (err: any) {
      setError(err.message || 'An error occurred.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this asset? This will permanently delete the file from your disk.')) return;
    setIsDeleting(true);
    setError('');
    try {
      const res = await fetch(`/api/assets?id=${asset.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'Failed to delete asset.');
      }
      onDelete(asset.id);
      onClose();
    } catch (err: any) {
      setError(err.message || 'An error occurred.');
    } finally {
      setIsDeleting(false);
    }
  };

  const previewStyle: React.CSSProperties = {
    transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
    transformOrigin: '0 0',
    transition: isDragging ? 'none' : 'transform 0.08s ease-out',
    userSelect: 'none',
  };

  const svgStrokeCssVar = { '--svg-stroke': STROKE_COLORS[strokeColor] } as React.CSSProperties;

  const PreviewContent = () => (
    <>
      {isSvg ? (
        <InlineSVG
          url={asset.webPath}
          className="preview-svg-inner"
          style={{ ...previewStyle, ...svgStrokeCssVar }}
          forceStroke={true}
        />
      ) : (
        <img
          src={asset.webPath}
          alt={asset.fileName}
          className="preview-img-inner"
          draggable={false}
          style={previewStyle}
        />
      )}
    </>
  );

  // ── Full-screen preview overlay ──────────────────────────────────────────
  if (isFullPreview) {
    return (
      <div
        className={`fullpreview-overlay preview-bg-${previewBg}`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        ref={previewContainerRef}
        style={{
          cursor: isDragging ? 'grabbing' : 'grab',
          touchAction: 'none',
        }}
      >
        {/* SVG color variable injection layer */}
        <div className="fullpreview-canvas" style={svgStrokeCssVar}>
          <PreviewContent />
        </div>

        {/* Controls bar */}
        <div className="fullpreview-toolbar" onClick={e => e.stopPropagation()}>
          <button className="preview-toolbar-btn" onClick={() => setIsFullPreview(false)} title="Exit Full Preview">✕ Exit</button>
          <div className="preview-toolbar-divider" />

          <button className={`preview-toolbar-btn ${previewBg === 'dark' ? 'active' : ''}`} onClick={() => setPreviewBg('dark')}>🌙 Dark</button>
          <button className={`preview-toolbar-btn ${previewBg === 'light' ? 'active' : ''}`} onClick={() => setPreviewBg('light')}>☀️ Light</button>
          <button className={`preview-toolbar-btn ${previewBg === 'grid' ? 'active' : ''}`} onClick={() => setPreviewBg('grid')}>🏁 Grid</button>

          {isSvg && (
            <>
              <div className="preview-toolbar-divider" />
              {(Object.keys(STROKE_LABELS) as StrokeColor[]).map(sc => (
                <button
                  key={sc}
                  className={`preview-toolbar-btn ${strokeColor === sc ? 'active' : ''}`}
                  onClick={() => setStrokeColor(sc)}
                >{STROKE_LABELS[sc]}</button>
              ))}
            </>
          )}

          <div className="preview-toolbar-divider" />
          <button className="preview-toolbar-btn" onClick={handleZoomOut} disabled={scale <= 0.25}>➖</button>
          <span className="preview-zoom-value">{Math.round(scale * 100)}%</span>
          <button className="preview-toolbar-btn" onClick={handleZoomIn} disabled={scale >= 10}>➕</button>
          <button className="preview-toolbar-btn" onClick={resetView}>Fit</button>
        </div>

        {/* Filename watermark */}
        <div className="fullpreview-label">{asset.fileName}</div>
      </div>
    );
  }

  // ── Normal modal ─────────────────────────────────────────────────────────
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content detail-modal-wide" onClick={e => e.stopPropagation()}>
        <button className="modal-close-btn" onClick={onClose} aria-label="Close">✕</button>

        <div className="detail-modal-grid">
          {/* ── Left: Preview Panel ──────────────────────────────── */}
          <div
            className={`detail-modal-left preview-bg-${previewBg}`}
            ref={previewContainerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onWheel={handleWheel}
            style={{
              cursor: isDragging ? 'grabbing' : 'grab',
              touchAction: 'none',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {/* Preview canvas — overflow cropped by parent */}
            <div
              className="preview-canvas"
              style={{
                position: 'absolute',
                inset: 0,
                ...svgStrokeCssVar,
              }}
            >
              <PreviewContent />
            </div>

            {/* Category badge */}
            <div className="asset-badge" style={{ zIndex: 11 }}>{asset.category}</div>

            {/* Expand button */}
            <button
              className="preview-expand-btn"
              onClick={e => { e.stopPropagation(); resetView(); setIsFullPreview(true); }}
              title="Open full-screen preview"
            >
              ⛶ Expand
            </button>

            {/* Toolbar */}
            <div className="preview-toolbar" onClick={e => e.stopPropagation()}>
              <div className="preview-toolbar-group">
                <button className={`preview-toolbar-btn ${previewBg === 'dark' ? 'active' : ''}`} onClick={() => setPreviewBg('dark')}>🌙</button>
                <button className={`preview-toolbar-btn ${previewBg === 'light' ? 'active' : ''}`} onClick={() => setPreviewBg('light')}>☀️</button>
                <button className={`preview-toolbar-btn ${previewBg === 'grid' ? 'active' : ''}`} onClick={() => setPreviewBg('grid')}>🏁</button>
              </div>

              {isSvg && (
                <>
                  <div className="preview-toolbar-divider" />
                  <div className="preview-toolbar-group">
                    {(Object.keys(STROKE_LABELS) as StrokeColor[]).map(sc => (
                      <button
                        key={sc}
                        className={`preview-toolbar-btn ${strokeColor === sc ? 'active' : ''}`}
                        onClick={() => setStrokeColor(sc)}
                        title={`Stroke: ${sc}`}
                      >{STROKE_LABELS[sc]}</button>
                    ))}
                  </div>
                </>
              )}

              <div className="preview-toolbar-divider" />

              <div className="preview-toolbar-group">
                <button className="preview-toolbar-btn" onClick={handleZoomOut} disabled={scale <= 0.25}>➖</button>
                <span className="preview-zoom-value">{Math.round(scale * 100)}%</span>
                <button className="preview-toolbar-btn" onClick={handleZoomIn} disabled={scale >= 10}>➕</button>
                <button className="preview-toolbar-btn" onClick={resetView} title="Reset view">Fit</button>
              </div>
            </div>
          </div>

          {/* ── Right: Editing Panel ─────────────────────────────── */}
          <div className="detail-modal-right">
            {error && (
              <div style={{ color: 'var(--accent-pink)', marginBottom: '1rem', fontSize: '0.9rem', fontWeight: 600 }}>
                ⚠ {error}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <input
                type="text"
                className="detail-title-input"
                value={fileName}
                onChange={e => setFileName(e.target.value)}
                placeholder="Asset Name"
              />
              <span style={{ fontSize: '1rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {fileExt}
              </span>
            </div>

            <div className="detail-metadata-row" style={{ marginTop: '1rem' }}>
              <div className="meta-field">
                <label>Category</label>
                {/* Combobox: shows suggestions but accepts any free-text value */}
                <input
                  type="text"
                  list="category-suggestions"
                  value={category}
                  onChange={e => setCategory(e.target.value.toLowerCase())}
                  placeholder="e.g. shelves, animals, signs…"
                  autoComplete="off"
                />
                <datalist id="category-suggestions">
                  {categories.map(cat => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
              <div className="meta-field">
                <label>Original Source</label>
                <input type="text" value={asset.originalZip} disabled style={{ opacity: 0.6 }} />
              </div>
            </div>

            <div className="meta-field" style={{ marginBottom: '1.5rem' }}>
              <label>Description of Elements</label>
              <textarea
                className="detail-description-textarea"
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Describe what elements are present in this design..."
              />
            </div>

            <div className="tags-editor-container">
              <div className="tags-label">Tags</div>
              <div className="tags-list">
                {tags.map(tag => (
                  <span key={tag} className="tag-editor-badge">
                    #{tag}
                    <button
                      type="button"
                      className="tag-remove-btn"
                      onClick={() => handleRemoveTag(tag)}
                    >✕</button>
                  </span>
                ))}
                <input
                  type="text"
                  className="tag-add-input"
                  placeholder="+ Add Tag"
                  value={newTag}
                  onChange={e => setNewTag(e.target.value)}
                  onKeyDown={handleAddTag}
                  title="Press Enter to add tag"
                />
              </div>
            </div>

            <div className="detail-modal-footer">
              <div className="filepath-display" title={asset.filePath}>
                {asset.filePath}
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', flexShrink: 0 }}>
                <button type="button" className="btn-secondary" onClick={handleCopyPath} disabled={isSaving || isDeleting}>
                  {copied ? '✓ Copied!' : 'Copy Path'}
                </button>
                <button type="button" className="btn-danger" onClick={handleDelete} disabled={isSaving || isDeleting}>
                  {isDeleting ? 'Deleting…' : 'Delete'}
                </button>
                <button type="button" className="btn-primary" onClick={handleSave} disabled={isSaving || isDeleting}>
                  {isSaving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
