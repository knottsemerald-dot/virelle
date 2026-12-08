import { Sun, Contrast, Palette, RotateCw, RotateCcw } from 'lucide-react';
import Cropper from 'react-easy-crop';
import { useContext } from 'react';
import { cn } from '../../lib/utils';
import { DeskShellContext } from '../DeskChrome';
import { DeskSlider } from '../DesktopLookCard';
import type { EditPanelProps } from './types';
import { EDIT_CROP_ASPECT_OPTIONS } from './constants';

export function EditPanel({
  colors,
  themeMode,
  currentImage,
  crop,
  setCrop,
  zoom,
  setZoom,
  rotation,
  setRotation,
  brightness,
  setBrightness,
  contrast,
  setContrast,
  hue,
  setHue,
  cropAspect,
  setCropAspect,
  onCropComplete,
  resetEditState,
}: EditPanelProps) {
  const desk = useContext(DeskShellContext);
  if (desk) {
    const row = (name: string, value: number, min: number, max: number, unit: string, set: (v: number) => void) => (
      <div className="dk-lrow"><span className="dk-lkey dk-edit-key">{name}</span><DeskSlider label={name} value={value} min={min} max={max} onChange={set} /><em className="dk-draw-num">{value}{unit}</em></div>
    );
    return (
      <section className="dk-win dk-bwin dk-edit" style={{ ['--dk-bar' as string]: 'var(--dk-bar-3)', ['--dk-on-bar' as string]: 'var(--dk-on-bar-3)' }}>
        <div className="dk-bar"><span className="dk-bar-title">edit.png</span><span className="dk-apps-count">crop, rotate, color</span></div>
        <div className="dk-edit-stage" style={{ filter: `brightness(${brightness}%) contrast(${contrast}%) hue-rotate(${hue}deg)` }}>
          <Cropper
            image={currentImage.src}
            crop={crop}
            zoom={zoom}
            rotation={rotation}
            aspect={cropAspect}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
            showGrid={true}
            minZoom={0.1}
            maxZoom={5}
            restrictPosition={true}
          />
        </div>
        <div className="dk-lrow dk-lrow-top"><span className="dk-lkey dk-edit-key">crop</span>
          {EDIT_CROP_ASPECT_OPTIONS.map(opt => <button key={opt.label} type="button" className="dk-lchip" data-on={cropAspect === opt.value || undefined} aria-pressed={cropAspect === opt.value} onClick={() => setCropAspect(opt.value)}>{opt.label.toLowerCase()}</button>)}
        </div>
        {row('bright', brightness, 50, 150, '%', setBrightness)}
        {row('contrast', contrast, 50, 150, '%', setContrast)}
        {row('hue', hue, -180, 180, '°', setHue)}
        {row('rotate', rotation, -180, 180, '°', setRotation)}
        <div className="dk-ltools dk-ltools-end"><button type="button" className="dk-jbtn" onClick={resetEditState}>reset</button></div>
      </section>
    );
  }
  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex-1 relative" style={{ filter: `brightness(${brightness}%) contrast(${contrast}%) hue-rotate(${hue}deg)` }}>
        <Cropper
          image={currentImage.src}
          crop={crop}
          zoom={zoom}
          rotation={rotation}
          aspect={cropAspect}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={onCropComplete}
          showGrid={true}
          minZoom={0.1}
          maxZoom={5}
          restrictPosition={true}
        />
      </div>
      <div className={cn("p-4 space-y-3 overflow-y-auto max-h-[45vh]", colors.panelBg)}>
        {/* Crop aspect ratio */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={cn("text-xs font-medium uppercase tracking-wide mr-1", colors.textMuted)}>Crop:</span>
          {EDIT_CROP_ASPECT_OPTIONS.map(opt => (
            <button
              key={opt.label}
              onClick={() => setCropAspect(opt.value)}
              className={cn("px-2 py-0.5 rounded text-xs border transition-colors", cropAspect === opt.value ? "border-current" : cn(colors.panelBorder, colors.textMuted))}
              style={cropAspect === opt.value ? { borderColor: colors.accent, color: colors.accent } : undefined}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Sun className={cn("w-4 h-4 flex-shrink-0", colors.textMuted)} />
          <input type="range" min={50} max={150} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="flex-1" style={{ accentColor: colors.accent }} />
          <span className={cn("text-xs w-10 text-right", colors.textMuted)}>{brightness}%</span>
        </div>
        <div className="flex items-center gap-3">
          <Contrast className={cn("w-4 h-4 flex-shrink-0", colors.textMuted)} />
          <input type="range" min={50} max={150} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} className="flex-1" style={{ accentColor: colors.accent }} />
          <span className={cn("text-xs w-10 text-right", colors.textMuted)}>{contrast}%</span>
        </div>
        <div className="flex items-center gap-3">
          <Palette className={cn("w-4 h-4 flex-shrink-0", colors.textMuted)} />
          <input type="range" min={-180} max={180} value={hue} onChange={(e) => setHue(Number(e.target.value))} className="flex-1" style={{ accentColor: colors.accent }} />
          <span className={cn("text-xs w-10 text-right", colors.textMuted)}>{hue}°</span>
        </div>
        <div className="flex items-center gap-3">
          <RotateCw className={cn("w-4 h-4 flex-shrink-0", colors.textMuted)} />
          <input type="range" min={-180} max={180} value={rotation} onChange={(e) => setRotation(Number(e.target.value))} className="flex-1" style={{ accentColor: colors.accent }} />
          <span className={cn("text-xs w-10 text-right", colors.textMuted)}>{rotation}°</span>
        </div>
        <button onClick={resetEditState} className={cn("w-full py-2 rounded-lg text-sm flex items-center justify-center gap-2", colors.panelBorder, "border")}>
          <RotateCcw className="w-4 h-4" />Reset
        </button>
      </div>
    </div>
  );
}
