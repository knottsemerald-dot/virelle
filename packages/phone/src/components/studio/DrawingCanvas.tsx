import { PenTool, Eraser, Undo2, Trash2, ImagePlus, Loader2 } from 'lucide-react';
import { useContext } from 'react';
import { cn } from '../../lib/utils';
import { DeskShellContext } from '../DeskChrome';
import { DeskSlider } from '../DesktopLookCard';
import type { DrawingCanvasProps } from './types';
import { ACCENT_TEXT_COLOR_BY_THEME, DRAW_COLORS } from './constants';

export function DrawingCanvas({
  colors,
  themeMode,
  canvasRef,
  drawTool,
  setDrawTool,
  drawColor,
  setDrawColor,
  brushSize,
  setBrushSize,
  drawHistory,
  startDrawing,
  draw,
  stopDrawing,
  undoDraw,
  clearCanvas,
  sketchToReference,
  sendingSketch,
  referenceDrawerLabel,
  error,
}: DrawingCanvasProps) {
  const desk = useContext(DeskShellContext);
  if (desk) {
    return (
      <section className="dk-win dk-bwin dk-draw" style={{ ['--dk-bar' as string]: 'var(--dk-bar-4)', ['--dk-on-bar' as string]: 'var(--dk-on-bar-4)' }}>
        <div className="dk-bar"><span className="dk-bar-title">sketch.png</span><span className="dk-apps-count">{drawTool === 'eraser' ? 'eraser' : 'brush'} · {brushSize}px</span></div>
        <div className="dk-lrow">
          <span className="dk-lonoff" role="group" aria-label="Tool">
            <button type="button" data-on={drawTool === 'brush' || undefined} aria-pressed={drawTool === 'brush'} onClick={() => setDrawTool('brush')}><PenTool size={13} className="dk-inl" aria-hidden />brush</button>
            <button type="button" data-on={drawTool === 'eraser' || undefined} aria-pressed={drawTool === 'eraser'} onClick={() => setDrawTool('eraser')}><Eraser size={13} className="dk-inl" aria-hidden />eraser</button>
          </span>
          <span className="dk-draw-end">
            <button type="button" className="dk-jbtn" onClick={undoDraw} disabled={drawHistory.length <= 1}>undo</button>
            <button type="button" className="dk-jbtn" onClick={clearCanvas}>clear</button>
          </span>
        </div>
        <div className="dk-lrow dk-draw-colors" role="group" aria-label="Brush color">
          {DRAW_COLORS.map(c => <button key={c} type="button" className="dk-draw-color" aria-label={`Color ${c}`} aria-pressed={drawColor === c && drawTool === 'brush'} data-on={(drawColor === c && drawTool === 'brush') || undefined} style={{ backgroundColor: c }} onClick={() => { setDrawColor(c); setDrawTool('brush'); }} />)}
        </div>
        <div className="dk-lrow"><span className="dk-lkey">size</span><DeskSlider label="Brush size" value={brushSize} min={1} max={30} onChange={setBrushSize} /><em className="dk-draw-num">{brushSize}</em></div>
        {error && <div className="dk-lerr" role="alert">{error}</div>}
        <div className="dk-draw-pad">
          <canvas
            ref={canvasRef}
            width={1024}
            height={1024}
            onMouseDown={startDrawing}
            onMouseMove={draw}
            onMouseUp={stopDrawing}
            onMouseLeave={stopDrawing}
            onTouchStart={startDrawing}
            onTouchMove={draw}
            onTouchEnd={stopDrawing}
            style={{ touchAction: 'none' }}
          />
        </div>
        <div className="dk-ltools dk-ltools-top"><small className="dk-phint">{referenceDrawerLabel ? `adds this sketch to ${referenceDrawerLabel}'s photos and picks it.` : 'no people drawer to add it to yet.'}</small>
          <button type="button" className="dk-lbig dk-ssmall" onClick={() => void sketchToReference()} disabled={sendingSketch || !referenceDrawerLabel}>{sendingSketch ? 'ADDING…' : 'USE AS REFERENCE'}</button></div>
      </section>
    );
  }
  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className={cn("p-3 flex items-center gap-3 flex-wrap", colors.panelBg, "border-b", colors.panelBorder)}>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setDrawTool('brush')}
            className={cn("p-2 rounded-lg transition-colors", drawTool === 'brush' ? '' : colors.textMuted)}
            style={drawTool === 'brush' ? { backgroundColor: colors.accent, color: ACCENT_TEXT_COLOR_BY_THEME[themeMode] } : undefined}
          >
            <PenTool className="w-4 h-4" />
          </button>
          <button
            onClick={() => setDrawTool('eraser')}
            className={cn("p-2 rounded-lg transition-colors", drawTool === 'eraser' ? '' : colors.textMuted)}
            style={drawTool === 'eraser' ? { backgroundColor: colors.accent, color: ACCENT_TEXT_COLOR_BY_THEME[themeMode] } : undefined}
          >
            <Eraser className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center gap-1">
          {DRAW_COLORS.slice(0, 8).map(c => (
            <button
              key={c}
              onClick={() => { setDrawColor(c); setDrawTool('brush'); }}
              className="w-6 h-6 rounded-full border-2 transition-transform hover:scale-110"
              style={{ backgroundColor: c, borderColor: drawColor === c && drawTool === 'brush' ? colors.accent : 'transparent' }}
            />
          ))}
        </div>
        <div className="flex items-center gap-2 flex-1 min-w-[100px]">
          <input
            type="range"
            min={1}
            max={30}
            value={brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
            className="flex-1"
            style={{ accentColor: colors.accent }}
          />
          <span className={cn("text-xs w-6", colors.textMuted)}>{brushSize}</span>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={undoDraw} disabled={drawHistory.length <= 1} className={cn("p-2 rounded-lg", colors.textMuted, "disabled:opacity-30")}>
            <Undo2 className="w-4 h-4" />
          </button>
          <button onClick={clearCanvas} className={cn("p-2 rounded-lg", colors.textMuted)}>
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => void sketchToReference()}
          disabled={sendingSketch || !referenceDrawerLabel}
          className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50"
          style={{ backgroundColor: colors.accent, color: ACCENT_TEXT_COLOR_BY_THEME[themeMode] }}
          title={referenceDrawerLabel ? `Add this sketch to ${referenceDrawerLabel} and select it` : 'No reference drawer to add to'}
        >
          {sendingSketch ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
          Use as reference
        </button>
      </div>
      {error && <div className="mx-3 mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</div>}
      <div className="flex-1 flex items-center justify-center p-4 overflow-hidden">
        <canvas
          ref={canvasRef}
          width={1024}
          height={1024}
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
          className={cn("max-w-full max-h-full rounded-lg shadow-lg cursor-crosshair", colors.panelBorder, "border")}
          style={{ touchAction: 'none' }}
        />
      </div>
    </div>
  );
}
