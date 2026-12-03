import React from 'react';
import {buildGlassBorderCss} from '../lib/glass-border';
import type {GlassSettings} from '../lib/glass';
import { normalizeThemeAppearance, type ThemeAppearance } from '@bytelight/shared';
import { themeAssetUrl, buildAppearanceCss } from '../lib/appearance-css';

export const AppearanceRuntime = React.memo(function AppearanceRuntime({ appearance, section, legacyMotion, glass }: {
  appearance?: ThemeAppearance; section?: string; legacyMotion?: number; glass?: GlassSettings;
}) {
  const normalized = normalizeThemeAppearance(appearance);
  // The legacy phone slider already persisted this value; finally consume it.
  // 100/absent adds no CSS. New motion settings always take precedence.
  if (normalized.motion?.scale === undefined && normalized.motion?.duration === undefined && legacyMotion !== undefined && legacyMotion !== 100) {
    normalized.motion = { ...normalized.motion, scale: Math.max(0, Math.min(200, legacyMotion)) };
  }
  const css = buildGlassBorderCss(glass) + buildAppearanceCss(normalized, { section });
  return <>{css && <style data-appearance-runtime>{css}</style>}<IconTexture appearance={normalized} /></>;
});

/** A cheap inert paint plane, beneath glyphs and independent of text opacity.
 * Existing painted-glass ::before remains untouched; no backdrop compositor.
 */
export function BubblePaintLayers() {
  return <>
    <span aria-hidden="true" className="appearance-paint" />
    <span aria-hidden="true" className="appearance-border" />
  </>;
}

export function IconTexture({appearance, id = 'appearance-icon-texture'}: {appearance?: ThemeAppearance; id?: string}) {
 const overlay = normalizeThemeAppearance(appearance).controls?.icons?.overlay;
 if (!overlay?.assetId) return null;
 const scale=(overlay.scale ?? 100)/100;
 return <svg aria-hidden="true" width="0" height="0" style={{position:'absolute',pointerEvents:'none'}}><defs>
  <pattern id={id} patternUnits="objectBoundingBox" width={scale} height={scale} viewBox="0 0 24 24">
   <rect width="24" height="24" fill="var(--bytelight-icon, currentColor)" />
   <image href={themeAssetUrl(overlay.assetId)} width="24" height="24" preserveAspectRatio="xMidYMid slice" opacity={(overlay.opacity ?? 100)/100} />
  </pattern>
 </defs></svg>;
}
