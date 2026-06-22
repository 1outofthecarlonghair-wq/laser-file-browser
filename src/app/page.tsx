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

const CATEGORIES = [
  { id: 'all', label: 'All Items' },
  { id: 'seasons', label: 'Seasons' },
  { id: 'holidays', label: 'Holidays' },
  { id: 'shelves', label: 'Shelves' },
  { id: 'tea holders', label: 'Tea Holders' },
  { id: 'houses', label: 'Houses' },
  { id: 'animals', label: 'Animals' },
  { id: 'spiritual', label: 'Spiritual' },
  { id: 'other', label: 'Other/Uncategorized' }
];

export default function Home() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortOption, setSortOption] = useState('date_desc');
  
  // Modals
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [scanTriggeredCount, setScanTriggeredCount] = useState(0);

  // Fetch all assets from DB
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

  useEffect(() => {
    fetchAssets();
  }, [scanTriggeredCount]);

  // Compute counts for each category dynamically based on the full asset list
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: assets.length };
    
    // Initialize others to 0
    CATEGORIES.forEach(cat => {
      if (cat.id !== 'all') counts[cat.id] = 0;
    });

    assets.forEach(asset => {
      const cat = asset.category.toLowerCase();
      if (counts[cat] !== undefined) {
        counts[cat]++;
      } else {
        counts['other']++;
      }
    });

    return counts;
  }, [assets]);

  // Client-side filtering and sorting for instant responsiveness
  const filteredAndSortedAssets = useMemo(() => {
    let result = [...assets];

    // 1. Filter by category
    if (selectedCategory !== 'all') {
      result = result.filter(asset => asset.category.toLowerCase() === selectedCategory);
    }

    // 2. Filter by search query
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

    // 3. Sort
    result.sort((a, b) => {
      if (sortOption === 'name_asc') {
        return a.fileName.localeCompare(b.fileName);
      } else if (sortOption === 'name_desc') {
        return b.fileName.localeCompare(a.fileName);
      } else if (sortOption === 'date_asc') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else {
        // date_desc
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

    return result;
  }, [assets, selectedCategory, searchQuery, sortOption]);

  const handleAssetUpdate = (updatedAsset: Asset) => {
    setAssets(prev => prev.map(a => a.id === updatedAsset.id ? updatedAsset : a));
    // Also update current active selection if it's the one modified
    if (selectedAsset?.id === updatedAsset.id) {
      setSelectedAsset(updatedAsset);
    }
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
          {CATEGORIES.map(cat => (
            <li
              key={cat.id}
              className={`category-item ${selectedCategory === cat.id ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat.id)}
            >
              <span>{cat.label}</span>
              <span className="category-count">{categoryCounts[cat.id] || 0}</span>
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
            ⚙ Settings & Indexer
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
              placeholder="Search by name, description element, or tags..."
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
              animation: 'fadeIn 1s linear infinite'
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
                : 'Click "Scan Folder" or configure Settings to scan your directories and index your ZIP design collections.'}
            </p>
            {!searchQuery && selectedCategory === 'all' && (
              <button
                type="button"
                className="btn-primary"
                style={{ marginTop: '1.5rem' }}
                onClick={() => setShowSettings(true)}
              >
                Configure & Scan Now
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
