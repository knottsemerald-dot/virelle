import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Type } from 'lucide-react';
import { listThemeAssets, type ThemeAsset } from '../bytelight/theme-assets';
import { cn } from '../lib/utils';

type Colors = { panelBorder: string; panelBg: string; textMain: string; textMuted: string; accentText: string };

export function AssetCloset({ colors }: { colors: Colors }) {
  const [assets, setAssets] = useState<ThemeAsset[]>([]);
  const [error, setError] = useState('');
  const load = () => {
    setError('');
    void listThemeAssets().then(setAssets).catch(() => setError('Could not load the asset closet. Your files are unchanged.'));
  };
  useEffect(load, []);
  const images = assets.filter(asset => asset.kind === 'image');
  const fonts = assets.filter(asset => asset.kind === 'font');
  return <details className={cn('rounded-2xl border p-3', colors.panelBorder)} data-asset-closet="">
    <summary className={cn('cursor-pointer text-xs font-bold', colors.textMain)}>Asset Closet · {assets.length}</summary>
    <div className="space-y-4 pt-4">
      <p className={cn('text-[11px]', colors.textMuted)}>Everything you uploaded for a look, together. Pick assets from the matching editor below; this closet shows what is safely reusable.</p>
      {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
      <AssetShelf label="Images" icon={<ImageIcon size={14} />} assets={images} colors={colors} />
      <AssetShelf label="Fonts" icon={<Type size={14} />} assets={fonts} colors={colors} />
      <button type="button" onClick={load} className={cn('rounded-lg border px-3 py-1.5 text-[11px]', colors.panelBorder, colors.textMain)}>Refresh closet</button>
    </div>
  </details>;
}

function AssetShelf({ label, icon, assets, colors }: { label: string; icon: React.ReactNode; assets: ThemeAsset[]; colors: Colors }) {
  return <section className="space-y-2">
    <h4 className={cn('flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide', colors.accentText)}>{icon}{label} · {assets.length}</h4>
    {assets.length ? <div className="grid grid-cols-3 gap-2">{assets.map(asset => <div key={asset.id} className={cn('min-w-0 rounded-xl border p-2', colors.panelBorder, colors.panelBg)}>
      {asset.kind === 'image' ? <img src={asset.url} alt="" className="aspect-square w-full rounded-lg object-cover" /> : <div className="flex aspect-square items-center justify-center rounded-lg bg-white/5"><Type size={22} /></div>}
      <p className={cn('mt-1 truncate text-[9px]', colors.textMuted)} title={asset.name}>{asset.name}</p>
    </div>)}</div> : <p className={cn('text-[11px]', colors.textMuted)}>No {label.toLowerCase()} uploaded yet.</p>}
  </section>;
}
