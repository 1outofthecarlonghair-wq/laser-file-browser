'use client';

import React, { useState, useEffect, useMemo } from 'react';
import AssetCard from '@/components/AssetCard';
import AssetDetailModal from '@/components/AssetDetailModal';
import SettingsPanel from '@/components/SettingsPanel';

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

export default function Home() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortOption, setSortOption] = useState('date_desc');
  const [dbCategories, setDbCategories] = useState<string[]>([]);

  // Modals
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [scanTriggeredCount, setScanTriggeredCount] = useState(0);

  const fetchAssets = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/assets');
      if (res.ok) {
        const data = await res.json();
        setAssets(data);
      }
    } catch (error) {
      console.error('Failed to fetch assets:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const res = await fetch('/api/assets/categories');
      if (res.ok) {
        const data = await res.json();
        setDbCategories(data.categories || []);
      }
    } catch (error) {
      console.error('Failed to fetch categories:', error);
    }
  };

  useEffect(() => {
    fetchAssets();
    fetchCategories();
  }, [scanTriggeredCount]);

  // Build sidebar list: 'All Items' pinned at top, then every distinct category from DB + assets
  const sidebarCategories = useMemo(() => {
    const fromAssets = assets.map(a => a.category?.toLowerCase().trim()).filter(Boolean);
    const merged = Array.from(new Set([...dbCategories, ...fromAssets])).sort();
    return [
      { id: 'all', label: 'All Items' },
      ...merged.map(c => ({
        id: c,
        label: c.charAt(0).toUpperCase() + c.slice(1),
      })),
    ];
  }, [dbCategories, assets]);

  // Compute per-category counts from loaded assets
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: assets.length };
    assets.forEach(asset => {
      const cat = asset.category?.toLowerCase().trim() || 'other';
      counts[cat] = (counts[cat] ?? 0) + 1;
    });
    return counts;
  }, [assets]);

  // Client-side filtering and sorting
  const filteredAndSortedAssets = useMemo(() => {
    let result = [...assets];

    if (selectedCategory !== 'all') {
      result = result.filter(a => a.category?.toLowerCase().trim() === selectedCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(asset => {
        const name = asset.fileName.toLowerCase();
        const desc = (asset.description || '').toLowerCase();
        const tags = (asset.tags || '').toLowerCase();
        const zip = asset.originalZip.toLowerCase();
        return name.includes(q) || desc.includes(q) || tags.includes(q) || zip.includes(q);
      });
    }

    result.sort((a, b) => {
      if (sortOption === 'name_asc') return a.fileName.localeCompare(b.fileName);
      if (sortOption === 'name_desc') return b.fileName.localeCompare(a.fileName);
      if (sortOption === 'date_asc') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return result;
  }, [assets, selectedCategory, searchQuery, sortOption]);

  const handleAssetUpdate = (updatedAsset: Asset) => {
    setAssets(prev => prev.map(a => a.id === updatedAsset.id ? updatedAsset : a));
    if (selectedAsset?.id === updatedAsset.id) setSelectedAsset(updatedAsset);
    // Refresh category list in case a new category was added
    fetchCategories();
  };

  const handleAssetDelete = (id: string) => {
    setAssets(prev => prev.filter(a => a.id !== id));
    setSelectedAsset(null);
  };

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div className="logo-container">
          <div className="logo-icon">L</div>
          <h1 className="logo-text">LaserFileBrowser</h1>
        </div>

        <div className="sidebar-section-title">Categories</div>
        <ul className="category-list">
          {sidebarCategories.map(cat => (
            <li
              key={cat.id}
              className={`category-item ${selectedCategory === cat.id ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat.id)}
            >
              <span>{cat.label}</span>
              <span className="category-count">{categoryCounts[cat.id] ?? 0}</span>
            </li>
          ))}
        </ul>

        <div style={{ marginTop: 'auto' }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={() => setShowSettings(true)}
          >
            ⚙ Settings &amp; Indexer
          </button>
        </div>
      </aside>

      {/* Main Panel Content */}
      <main className="main-content">
        <header className="header-bar">
          <div className="search-container">
            <span className="search-icon">🔍</span>
            <input
              type="text"
              placeholder="Search by name, description, or tags..."
              className="search-input"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  fontSize: '1.1rem'
                }}
              >
                &times;
              </button>
            )}
          </div>

          <div className="header-actions">
            <select
              className="sort-select"
              value={sortOption}
              onChange={e => setSortOption(e.target.value)}
            >
              <option value="date_desc">Newest Added</option>
              <option value="date_asc">Oldest Added</option>
              <option value="name_asc">Name A-Z</option>
              <option value="name_desc">Name Z-A</option>
            </select>

            <button
              type="button"
              className="btn-primary"
              onClick={() => setShowSettings(true)}
            >
              ⚡ Scan Folder
            </button>
          </div>
        </header>

        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '50vh', gap: '1rem' }}>
            <span className="spinner" style={{
              width: '40px',
              height: '40px',
              border: '3px solid rgba(0, 242, 254, 0.1)',
              borderTopColor: 'var(--accent-blue)',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite'
            }}></span>
            <p style={{ color: 'var(--text-secondary)' }}>Loading catalog database...</p>
          </div>
        ) : filteredAndSortedAssets.length > 0 ? (
          <div className="asset-grid">
            {filteredAndSortedAssets.map(asset => (
              <AssetCard
                key={asset.id}
                asset={asset}
                onClick={() => setSelectedAsset(asset)}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-state-icon">📂</div>
            <h3 className="empty-state-title">No assets found</h3>
            <p className="empty-state-desc">
              {searchQuery || selectedCategory !== 'all'
                ? 'Try adjusting your search terms or selecting a different category filter.'
                : 'Click "Scan Folder" or configure Settings to scan your directories and index your design collections.'}
            </p>
            {!searchQuery && selectedCategory === 'all' && (
              <button
                type="button"
                className="btn-primary"
                style={{ marginTop: '1.5rem' }}
                onClick={() => setShowSettings(true)}
              >
                Configure &amp; Scan Now
              </button>
            )}
          </div>
        )}
      </main>

      {/* Asset Detail Overlay */}
      {selectedAsset && (
      <AssetDetailModal
          asset={selectedAsset}
          onClose={() => setSelectedAsset(null)}
          onUpdate={handleAssetUpdate}
          onDelete={handleAssetDelete}
          categories={dbCategories}
        />
      )}

      {/* Settings & Scanner Panel Overlay */}
      {showSettings && (
        <SettingsPanel
          onClose={() => setShowSettings(false)}
          onScanComplete={() => {
            setScanTriggeredCount(prev => prev + 1);
          }}
        />
      )}
    </div>
  );
}
