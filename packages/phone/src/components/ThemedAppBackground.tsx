import React, { useEffect, useState, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { normalizeThemeAppearance } from '@bytelight/shared';
import type { AppTheme } from '../types';
import { textureAlpha, textureFitVars, textureSource } from '../lib/glass';
import { bakeTexture } from '../lib/texture';
import { paintFrost } from '../lib/frost';
import { useMovingWallpaper } from '../lib/moving-wallpaper';
import { themeAssetUrl } from '../lib/appearance-css';

// Legacy uploads may be data URLs or remote images. New appearance assets are
// always opaque server IDs. Never allow active schemes or interpolate raw CSS.
export function safeWallpaperSource(value: unknown): string | undefined {
  return typeof value === 'string' && (/^https?:\/\//i.test(value) || /^data:image\/[a-z\d.+-]+[;,]/i.test(value)
    || /^blob:https?:\/\//i.test(value) || /^\/(?!\/)/.test(value)) ? value : undefined;
}

export const AppBackground = React.memo(function AppBackground({ theme }: { theme: AppTheme }) {
  const [slideshowIndex, setSlideshowIndex] = useState(0);
  const settings = normalizeThemeAppearance(theme.appearance);
  const wallpaper = settings.wallpaper;
  const reduced = useReducedMotion();
  const interval = (wallpaper?.slideshowInterval ?? 10) * 1000;
  const wallpapers = theme.wallpapers;
  const slideshow = !wallpaper?.assetId && theme.slideshowEnabled && !!wallpapers?.length;
  useEffect(() => {
    if (!slideshow || !wallpapers || wallpapers.length <= 1) return;
    const timer = setInterval(() => setSlideshowIndex(value => (value + 1) % wallpapers.length), interval);
    return () => clearInterval(timer);
  }, [slideshow, wallpapers, interval]);
  const source = wallpaper?.assetId ? themeAssetUrl(wallpaper.assetId)
    : safeWallpaperSource(slideshow ? wallpapers![slideshowIndex % wallpapers!.length] : theme.wallpaper);
  const moving = useMovingWallpaper();
  const movingOn = Boolean(!wallpaper?.assetId && theme.movingWallpaper && moving);
  const frostOn = theme.glass?.bubbleFrost === 'painted';
  const frostSrc = movingOn ? safeWallpaperSource(theme.movingPoster) : source;
  const frostBlur = Math.max(6, theme.glass?.blur ?? 14);
  useEffect(() => {
    const root = document.documentElement;
    if (!frostOn || !frostSrc) {
      root.style.removeProperty('--bl-frost-image');
      return;
    }
    let cancelled = false;
    const page = getComputedStyle(root).getPropertyValue('--bytelight-page').trim() || '#000000';
    void paintFrost(frostSrc, { page, blurPx: frostBlur }).then((url) => {
      if (cancelled) return;
      if (url) root.style.setProperty('--bl-frost-image', `url("${url}")`);
      else root.style.removeProperty('--bl-frost-image');
    });
    return () => { cancelled = true; };
  }, [frostOn, frostSrc, frostBlur, theme.mode, theme.id]);

  // Her glass texture (Slice 3): baked once at her strength and shared by
  // every glass surface through --bl-tex-image; html.bl-tex switches the
  // texture rules in index.css on. Fit sets size / repeat / attachment.
  const texSrc = textureSource(theme.glass);
  const texAlpha = textureAlpha(theme.glass);
  const texFit = theme.glass?.textureFit;
  useEffect(() => {
    const root = document.documentElement;
    for (const [k, v] of Object.entries(textureFitVars(theme.glass))) root.style.setProperty(k, v);
    if (!texSrc) {
      root.classList.remove('bl-tex');
      root.style.removeProperty('--bl-tex-image');
      return;
    }
    let cancelled = false;
    let made: string | null = null;
    // A short wait so dragging the strength slider doesn't bake on every step.
    const t = setTimeout(() => {
      void bakeTexture(texSrc, texAlpha).then((url) => {
        if (cancelled) { if (url) URL.revokeObjectURL(url); return; }
        made = url;
        if (url) {
          root.style.setProperty('--bl-tex-image', `url("${url}")`);
          root.classList.add('bl-tex');
        } else {
          root.classList.remove('bl-tex');
          root.style.removeProperty('--bl-tex-image');
        }
      });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(t);
      // Free the previous copy once the next one has had a moment to land.
      if (made) { const old = made; setTimeout(() => URL.revokeObjectURL(old), 3000); }
    };
  }, [texSrc, texAlpha, texFit]);

  if (movingOn && moving) return <MovingBackground url={moving.url} kind={moving.kind} poster={theme.movingPoster} />;
  if (!source) return null;
  const opacity = (wallpaper?.opacity ?? 80) / 100;
  const animate = slideshow && !reduced && settings.motion?.enabled !== false && settings.motion?.wallpaper !== false
    && settings.motion?.reduceMotion !== true;
  const scale = (settings.motion?.scale ?? theme.fx?.motion ?? 100) / 100;
  const duration = animate ? (wallpaper?.transitionDuration ?? (settings.motion?.duration === undefined ? 0.5 : settings.motion.duration / 1000)) * scale : 0;
  const style: React.CSSProperties = {
    objectFit: wallpaper?.fit === 'stretch' ? 'fill' : wallpaper?.fit ?? 'cover',
    objectPosition: `${wallpaper?.positionX ?? 50}% ${wallpaper?.positionY ?? 50}%`,
    transform: wallpaper?.zoom === undefined ? undefined : `scale(${wallpaper.zoom / 100})`,
    filter: wallpaper?.blur === undefined ? undefined : `blur(${wallpaper.blur}px)`,
    mixBlendMode: wallpaper?.blend,
  };
  const repeating = wallpaper?.repeat && wallpaper.repeat !== 'none';
  return <>
    <AnimatePresence>
      {repeating ? <motion.div key={source} data-appearance-wallpaper aria-hidden="true"
        initial={slideshow ? { opacity: 0 } : false} animate={{ opacity }} exit={{ opacity: 0 }} transition={{ duration }}
        className="absolute inset-0 z-0 pointer-events-none w-full h-full"
        style={{ ...style, backgroundImage: `url(${JSON.stringify(source)})`,
          backgroundRepeat: wallpaper.repeat, backgroundPosition: style.objectPosition,
          backgroundSize: wallpaper.fit === 'stretch' ? '100% 100%' : wallpaper.fit ?? 'auto' }} />
      : <motion.img key={source} data-appearance-wallpaper
        initial={slideshow ? { opacity: 0 } : false} animate={{ opacity }} exit={{ opacity: 0 }} transition={{ duration }}
        className="absolute inset-0 z-0 pointer-events-none w-full h-full object-cover"
        src={source} alt={slideshow ? 'Slideshow' : 'Wallpaper'} referrerPolicy="no-referrer" style={style} />}
    </AnimatePresence>
    {!!wallpaper?.dim && <span aria-hidden="true" data-appearance-wallpaper-dim className="absolute inset-0 z-0 pointer-events-none"
      style={{ backgroundColor: '#000', opacity: wallpaper.dim / 100 }} />}
    {wallpaper?.colorWash?.color && <span aria-hidden="true" data-appearance-wallpaper-wash className="absolute inset-0 z-0 pointer-events-none"
      style={{ backgroundColor: wallpaper.colorWash.color, opacity: (wallpaper.colorWash.opacity ?? 100) / 100 }} />}
  </>;
});

function MovingBackground({ url, kind, poster }: { url: string; kind: 'video' | 'image'; poster?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [reduce, setReduce] = useState(() =>
    typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const on = () => setReduce(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const sync = () => {
      if (document.hidden) v.pause();
      else void v.play().catch(() => { /* autoplay refused: the poster stays */ });
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [url, reduce]);
  const cls = 'absolute inset-0 z-0 opacity-80 pointer-events-none w-full h-full object-cover';
  if (reduce && poster) return <img className={cls} src={poster} alt="Wallpaper" />;
  if (kind === 'image') return <img className={cls} src={url} alt="Wallpaper" />;
  return <video ref={ref} className={cls} src={url} poster={poster} autoPlay muted loop playsInline preload="auto" disablePictureInPicture aria-hidden="true" />;
}

