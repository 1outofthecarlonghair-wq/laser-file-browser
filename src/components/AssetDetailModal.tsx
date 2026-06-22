'use client';

import React, { useState, useEffect } from 'react';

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
}

const CATEGORIES = [
  'seasons',
  'holidays',
  'shelves',
  'tea holders',
  'houses',
  'animals',
  'spiritual',
  'other'
];

export default function AssetDetailModal({
  asset,
  onClose,
  onUpdate,
  onDelete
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

  // Extract extension and base filename
  const fileExt = asset.fileName.substring(asset.fileName.lastIndexOf('.'));
  
  useEffect(() => {
    // Strip extension for easy editing
    const baseName = asset.fileName.substring(0, asset.fileName.lastIndexOf('.'));
    setFileName(baseName);
    setDescription(asset.description || '');
    setCategory(asset.category);
    setTags(asset.tags ? asset.tags.split(',').filter(Boolean) : []);
    setError('');
  }, [asset]);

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
    
    // Ensure clean filename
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
    if (!confirm('Are you sure you want to delete this asset? This will permanently delete the file from your disk.')) {
      return;
    }
    
    setIsDeleting(true);
    setError('');

    try {
      const res = await fetch(`/api/assets?id=${asset.id}`, {
        method: 'DELETE'
      });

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

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <button className="modal-close-btn" onClick={onClose} aria-label="Close">
          &times;
        </button>

        <div className="detail-modal-grid">
          {/* Left Preview */}
          <div className="detail-modal-left">
            <div className="asset-badge">{asset.category}</div>
            <img
              src={asset.webPath}
              alt={asset.fileName}
              className="detail-modal-preview"
            />
          </div>

          {/* Right Editing Panel */}
          <div className="detail-modal-right">
            {error && (
              <div style={{ color: 'var(--accent-pink)', marginBottom: '1rem', fontSize: '0.9rem', fontWeight: 600 }}>
                Error: {error}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center' }}>
              <input
                type="text"
                className="detail-title-input"
                value={fileName}
                onChange={e => setFileName(e.target.value)}
                placeholder="Asset Name"
              />
              <span style={{ fontSize: '1.2rem', color: 'var(--text-muted)', marginRight: '0.5rem' }}>
                {fileExt}
              </span>
            </div>

            <div className="detail-metadata-row" style={{ marginTop: '1rem' }}>
              <div className="meta-field">
                <label>Category</label>
                <select value={category} onChange={e => setCategory(e.target.value)}>
                  {CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>
                      {cat.charAt(0).toUpperCase() + cat.slice(1)}
                    </option>
                  ))}
                </select>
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
                      title="Remove tag"
                    >
                      &times;
                    </button>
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
              <div className="filepath-display" title="Local absolute path to file">
                {asset.filePath}
              </div>
              
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleCopyPath}
                  disabled={isSaving || isDeleting}
                >
                  {copied ? 'Copied!' : 'Copy Path'}
                </button>

                <button
                  type="button"
                  className="btn-danger"
                  onClick={handleDelete}
                  disabled={isSaving || isDeleting}
                >
                  {isDeleting ? 'Deleting...' : 'Delete'}
                </button>

                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleSave}
                  disabled={isSaving || isDeleting}
                >
                  {isSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
