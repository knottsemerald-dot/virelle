import React, { useEffect, useState } from 'react';
import { ThemePresetPanel } from './ThemePresetPanel';
import { listThemeAssets, type ThemeAsset } from '../bytelight/theme-assets';
type Props = Omit<React.ComponentProps<typeof ThemePresetPanel>, 'assets' | 'onAssetsChange'>;
export function EarlierLooks(props: Props) {
 const [assets,setAssets]=useState<ThemeAsset[]>([]);
 const [ready,setReady]=useState(false);
 const [error,setError]=useState('');
 useEffect(()=>{
  let cancelled=false;
  listThemeAssets().then(items=>{if(!cancelled){setAssets(items);setReady(true)}})
   .catch(()=>{if(!cancelled)setError('Could not load your saved-look assets. Reopen Settings to retry.')});
  return ()=>{cancelled=true};
 },[]);
 if(error)return <p role="alert" className="text-xs text-amber-400">{error}</p>;
 if(!ready)return <p className="text-xs">Loading saved looks…</p>;
 return <ThemePresetPanel {...props} assets={assets} onAssetsChange={setAssets}/>;
}
