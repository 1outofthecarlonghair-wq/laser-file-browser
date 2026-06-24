'use client';

import React, { useState, useEffect, useRef } from 'react';

interface InlineSVGProps {
  url: string;
  className?: string;
  style?: React.CSSProperties;
  /** If true, forces all strokes to a visible color (for laser-cut SVGs) */
  forceStroke?: boolean;
}

/**
 * Inlines an SVG, applying overrides to make laser-cut designs (thin strokes, no fills)
 * visible in the UI regardless of original stroke colors or widths.
 */
export default function InlineSVG({ url, className, style, forceStroke = true }: InlineSVGProps) {
  const [svgContent, setSvgContent] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLoading(true);
    setError(false);
    setSvgContent('');

    fetch(url)
      .then(res => {
        if (!res.ok) throw new Error('Failed to load SVG');
        return res.text();
      })
      .then(text => {
        // Strip XML declaration, DOCTYPE, and comments
        let cleanSvg = text
          .replace(/<\?xml[\s\S]*?\?>/i, '')
          .replace(/<!DOCTYPE[\s\S]*?>/i, '')
          .trim();

        if (forceStroke) {
          // Inject a <style> block into the SVG that forces all stroke elements to be visible.
          // Use a high-specificity rule. We target all shape elements.
          // The CSS custom property var(--svg-stroke) allows the parent to theme the color.
          const styleOverride = `<style>
svg * {
  vector-effect: non-scaling-stroke !important;
}
svg path, svg circle, svg rect, svg line, svg polyline, svg polygon, svg ellipse {
  stroke: var(--svg-stroke, #ff3366) !important;
  stroke-width: 1.5px !important;
  fill: none !important;
}
svg use {
  color: var(--svg-stroke, #ff3366);
}
</style>`;
          // Insert the style block right after the opening <svg> tag
          cleanSvg = cleanSvg.replace(/(<svg[^>]*>)/i, `$1${styleOverride}`);

          // Also ensure the SVG root itself has width/height="100%" for proper scaling
          cleanSvg = cleanSvg
            .replace(/(<svg[^>]*)\bwidth="[^"]*"/i, '$1width="100%"')
            .replace(/(<svg[^>]*)\bheight="[^"]*"/i, '$1height="100%"');

          // If width/height attributes are missing entirely, add them
          if (!/<svg[^>]*\bwidth=/i.test(cleanSvg)) {
            cleanSvg = cleanSvg.replace(/(<svg)/i, '$1 width="100%" height="100%"');
          }
        }

        setSvgContent(cleanSvg);
        setLoading(false);
      })
      .catch(err => {
        console.error('Error in InlineSVG:', err);
        setError(true);
        setLoading(false);
      });
  }, [url, forceStroke]);

  if (loading) {
    return (
      <div
        className={className}
        style={{
          ...style,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span style={{
          display: 'inline-block',
          width: '24px',
          height: '24px',
          border: '2px solid rgba(0, 242, 254, 0.15)',
          borderTopColor: 'var(--accent-blue)',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }} />
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={className}
        style={{
          ...style,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          fontSize: '0.8rem',
          flexDirection: 'column',
          gap: '0.5rem',
        }}
      >
        <span style={{ fontSize: '1.5rem', opacity: 0.5 }}>⚠️</span>
        <span>Preview unavailable</span>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={className}
      style={style}
      dangerouslySetInnerHTML={{ __html: svgContent }}
    />
  );
}
