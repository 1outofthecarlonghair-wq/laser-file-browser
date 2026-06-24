'use client';

import React from 'react';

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

import InlineSVG from './InlineSVG';

interface AssetCardProps {
  asset: Asset;
  onClick: () => void;
}

export default function AssetCard({ asset, onClick }: AssetCardProps) {
  const tagsList = asset.tags ? asset.tags.split(',').filter(Boolean).slice(0, 3) : [];
  const isSvg = asset.webPath.toLowerCase().endsWith('.svg');

  return (
    <div className="asset-card" onClick={onClick}>
      <div className="asset-badge">{asset.category}</div>
      <div className="asset-preview-container">
        {/* Render SVG inline, or PNG preview natively */}
        {isSvg ? (
          <InlineSVG
            url={asset.webPath}
            className="asset-preview-svg"
            style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          />
        ) : (
          <img
            src={asset.webPath}
            alt={asset.fileName}
            className="asset-preview"
            loading="lazy"
          />
        )}
      </div>
      <div className="asset-info">
        <h3 className="asset-title" title={asset.fileName}>
          {asset.fileName.replace(/\.(svg|png)$/i, '')}
        </h3>
        <p className="asset-desc-preview">
          {asset.description || 'No description available.'}
        </p>
        <div className="asset-tags-preview">
          {tagsList.map(tag => (
            <span key={tag} className="tag-badge">
              #{tag}
            </span>
          ))}
          {asset.tags && asset.tags.split(',').filter(Boolean).length > 3 && (
            <span className="tag-badge">...</span>
          )}
        </div>
      </div>
    </div>
  );
}
