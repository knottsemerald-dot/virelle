// Copyright 2026 Aerie Systems. Licensed under the Apache License 2.0.
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { DeskWin } from './DeskBits';
import { thumbSrc } from '../lib/thumb';
import { shapeOutline } from '../lib/studio-desk';
import { BookOpen, Brush, ChevronLeft, Dices, Download, Eye, Hourglass, Loader2, Palette, ScanFace, Scissors, Settings, Sparkles, Star, Users, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { useAuth } from '../bytelight';
import { Button, SegmentedControl } from '../ui';
import { CODEX_MODELS, ANTIGRAVITY_MODELS, OPENART_MODELS, SIZE_PRESETS, RefsPanel, useStudioState, type StudioAppProps, type GeneratedImage } from './studio';
import { RecentGalleryRail } from './studio/RecentGalleryRail';
import { StudioGalleryView } from './studio/StudioGalleryView';
import { MyStylesPanel } from './studio/MyStylesPanel';
import { PromptGamePanel } from './studio/PromptGamePanel';
import { StudioSettingsPanel } from './studio/StudioSettingsPanel';
import { studioRequest, wordsFirst, type ImageSettings, type StyleLibrary, type SavedStyle } from './studio/my-styles';
import { ZoomableImage } from './ZoomableImage';
import { StudioTransformPanel } from './studio/StudioTransformPanel';
import { SpellbookPanel } from './studio/SpellbookPanel';
import { DrawingCanvas } from './studio/DrawingCanvas';
import { EditPanel } from './studio/EditPanel';

export function StudioApp({ onClose, onJumpToMessage, themeConfig, themeMode }: StudioAppProps) {
  const colors = themeConfig[themeMode];
  const auth = useAuth();
  const [section, setSection] = useState<'create' | 'gallery' | 'styles' | 'face' | 'smash' | 'spellbook'>('create');
  const [library, setLibrary] = useState<StyleLibrary>({ styles: [], defaultChatStyleId: null });
  const [settings, setSettings] = useState<ImageSettings | null>(null);
  const [styleId, setStyleId] = useState(''), [imageModelId, setImageModelId] = useState('subscription-auto');
  const [busy, setBusy] = useState(false), [enhancing, setEnhancing] = useState(false), [suggestion, setSuggestion] = useState(''), [notice, setNotice] = useState('');
  const [preview, setPreview] = useState(false), [previewBusy, setPreviewBusy] = useState(false);
  const [previewText, setPreviewText] = useState('');
  const [writtenSlugs, setWrittenSlugs] = useState<string[]>([]);
  const [galleryDescriptions, setGalleryDescriptions] = useState<NonNullable<GeneratedImage['subjectDescriptions']>>([]);
  const desk = useContext(DeskShellContext);
  // Desktop look: the prompt game window and the rest of the shape list are folded until asked for.
  const [gameOpen, setGameOpen] = useState(false), [moreShapes, setMoreShapes] = useState(false);
  const previewRequest = useRef(0);
  const uploadInput = useRef<HTMLInputElement>(null);
  const state = useStudioState({ themeMode, codexModels: CODEX_MODELS, antigravityModels: ANTIGRAVITY_MODELS, openartModels: OPENART_MODELS, promptStyles: [{ name: 'None', style: '' }], sizePresets: SIZE_PRESETS });
  const { drawers, selectedSubjects, oneOffRefs, setOneOffRefs, addOneOffRefs, viewMode, setViewMode, size, setSize, customWidth, setCustomWidth, customHeight, setCustomHeight, prompt, setPrompt, activeJobs, error, currentImage, setCurrentImage, history, folders, setFolders, uploadingFor, newDrawerName, setNewDrawerName, creatingDrawer, refInputRefs, loadDrawers, deleteRefImage, createDrawer, renameDrawer, deleteDrawer, handleRefFileChange, handleDownload, prepareDownload, selectFromHistory, reloadRecent } = state;
  const reloadLibrary = useCallback(async () => setLibrary(await studioRequest<StyleLibrary>('styles')), []);
  const reloadSettings = useCallback(async () => setSettings(await studioRequest<ImageSettings>('settings')), []);
  useEffect(() => {
    if (auth.checking || (auth.required && !auth.authenticated)) return;
    state.setError(null);
    Promise.all([reloadLibrary(), reloadSettings(), loadDrawers(), reloadRecent()]).catch(e => setNotice(e.message));
  }, [auth.checking, auth.required, auth.authenticated, reloadLibrary, reloadSettings]);
  const selectedStyle = library.styles.find(s => s.id === styleId);
  useEffect(() => { ++previewRequest.current; setPreview(false); }, [prompt, styleId, imageModelId, size, customWidth, customHeight, selectedSubjects, writtenSlugs, galleryDescriptions, drawers, oneOffRefs, selectedStyle?.revision]);
  const selectedModel = settings?.models.find(m => m.id === imageModelId);
  useEffect(() => { if (error) setNotice(''); }, [error]);
  const defaultStyle = library.styles.find(s => s.id === library.defaultChatStyleId);
  const photoSubjects = selectedSubjects.flatMap(slug => writtenSlugs.includes(slug) ? [] : drawers.filter(d => d.slug === slug));
  const subjectReferences = {
    subjects: photoSubjects.map(d => d.slug),
    descriptionSubjects: drawers.filter(d => writtenSlugs.includes(d.slug) && !galleryDescriptions.some(ref => ref.slug === d.slug)).map(d => d.slug),
    subjectDescriptions: galleryDescriptions.filter(ref => writtenSlugs.includes(ref.slug) && drawers.some(d => d.slug === ref.slug)),
  };
  const missingDescription = drawers.some(d => subjectReferences.descriptionSubjects.includes(d.slug) && !d.description);
  const refCount = (selectedStyle?.references.length ?? 0) + photoSubjects.reduce((n, d) => n + d.refs.length, 0) + oneOffRefs.length;
  // A style set to written subjects starts the people already picked as words (those
  // with words saved). It is only the starting choice: the three-way buttons below
  // still decide each picture. Runs when the style changes, not on every pick.
  const styleSubjects = selectedStyle?.subjects;
  useEffect(() => {
    const move = wordsFirst(selectedStyle, selectedSubjects, writtenSlugs, drawers);
    if (!move.length) return;
    state.setSelectedSubjects(prev => prev.filter(s => !move.includes(s)));
    setWrittenSlugs(prev => [...prev, ...move]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleId, styleSubjects]);
  const chooseSubjectMode = (slug: string, mode: 'none' | 'description' | 'photos') => {
    state.setSelectedSubjects(prev => mode === 'photos' ? [...prev.filter(s => s !== slug), slug] : prev.filter(s => s !== slug));
    setWrittenSlugs(prev => mode === 'description' ? [...prev.filter(s => s !== slug), slug] : prev.filter(s => s !== slug));
    setGalleryDescriptions(prev => prev.filter(ref => ref.slug !== slug));
  };
  const panel = cn('rounded-2xl border p-4 backdrop-blur-md', colors.panelBg, colors.panelBorder);
  const field = cn('rounded-xl border p-3 text-sm w-full', colors.panelBg, colors.panelBorder, colors.textMain);
  const go = (next: typeof section) => { setSection(next); setViewMode('generate'); setNotice(''); };
  const usePrompt = (image: GeneratedImage, setup: boolean) => {
    if (setup) { selectFromHistory(image); setImageModelId(image.imageModelId ?? (image.backend === 'openai' && settings?.models.some(m => m.id === image.model) ? image.model : 'subscription-auto')); }
    setPrompt(image.sourcePrompt ?? image.prompt); setSuggestion('');
    if (setup) {
      const descriptions = image.subjectDescriptions ?? [];
      setWrittenSlugs(descriptions.map(ref => ref.slug));
      setGalleryDescriptions(descriptions);
      const saved = library.styles.find(s => s.id === image.styleId); setStyleId(saved?.id ?? '');
      if (image.styleId && !saved) setNotice('That saved style was deleted. The scene was restored without it.');
    } else setStyleId('');
    setSection('create'); setViewMode('generate');
  };
  const generate = async () => {
    if (busy) return; setBusy(true); setNotice('');
    try {
      if (styleId && !selectedStyle) throw new Error('This style was deleted. Select a style again.');
      await studioRequest('generate', 'POST', { prompt, sourcePrompt: prompt, styleId, imageModelId, ...subjectReferences, oneOffRefs: oneOffRefs.map(r => r.token), size, customWidth, customHeight, async: true });
      setNotice('Image submitted. Generation status appears in the job tray.');
    } catch (e) { setNotice((e as Error).message); } finally { setBusy(false); }
  };
  const enhance = async () => { setEnhancing(true); setNotice(''); try { const r = await studioRequest<{ enhanced: string }>('enhance', 'POST', { prompt, styleId }); setSuggestion(r.enhanced); } catch (e) { setNotice((e as Error).message); } finally { setEnhancing(false); } };
  const star = async () => { try { setLibrary(await studioRequest<StyleLibrary>('styles/default-chat', 'PUT', { styleId: library.defaultChatStyleId === styleId ? null : styleId })); } catch (e) { setNotice((e as Error).message); } };
  const showPreview = async () => {
    if (preview) { setPreview(false); return; }
    const request = ++previewRequest.current;
    setPreviewBusy(true); setNotice('');
    try {
      const data = await studioRequest<{ prompt: string; style: SavedStyle | null }>('preview', 'POST', { prompt, styleId, imageModelId, ...subjectReferences });
      if (request === previewRequest.current) { setPreviewText(data.prompt); setPreview(true); }
    } catch (e) { if (request === previewRequest.current) setNotice((e as Error).message); } finally { setPreviewBusy(false); }
  };
  const deskTools = [
    { id: 'face', label: ['face', 'transplant'], Icon: ScanFace, slot: 2 },
    { id: 'smash', label: ['smash', '& mash'], Icon: Scissors, slot: 5 },
    { id: 'spellbook', label: ['spellbook'], Icon: BookOpen, slot: 3 },
  ] as const;
  const deskNav = desk ? <>
    <div className="dk-qtabs" data-desk="" role="tablist" aria-label="Studio">
      {([{ value: 'create', label: 'create' }, { value: 'gallery', label: 'gallery' }, { value: 'styles', label: 'my styles' }] as const).map(t => <button key={t.value} type="button" role="tab" aria-selected={section === t.value} className="dk-thread-tab" data-on={section === t.value} onClick={() => go(t.value)}>{t.label}</button>)}
    </div>
    <section className="dk-win dk-apps-top">
      <div className="dk-bar">
        <button type="button" className="dk-apps-back" aria-label="Close Studio" onClick={onClose}>◂</button>
        <span className="dk-bar-title">art_studio.exe</span>
        <button type="button" className="dk-qbar-link" aria-pressed={section === 'create' && viewMode === 'refs'} onClick={() => { setSection('create'); setViewMode(viewMode === 'refs' ? 'generate' : 'refs'); }}>people</button>
        <button type="button" className="dk-qbar-link" aria-pressed={section === 'create' && viewMode === 'settings'} onClick={() => { setSection('create'); setViewMode(viewMode === 'settings' ? 'generate' : 'settings'); }}>settings</button>
        <span className="dk-dots" aria-hidden><i /><i /><i /></span>
      </div>
      <div className="dk-sicons">
        {deskTools.map(tool => <button key={tool.id} type="button" className="dk-sico" aria-pressed={section === tool.id} data-on={section === tool.id || undefined} onClick={() => go(section === tool.id ? 'create' : tool.id)}><i style={{ background: `var(--dk-bar-${tool.slot})`, color: `var(--dk-on-bar-${tool.slot})` }} aria-hidden><tool.Icon size={20} strokeWidth={2.25} /></i>{tool.label.map(line => <span key={line}>{line}</span>)}</button>)}
        <button type="button" className="dk-sico" aria-pressed={section === 'create' && viewMode === 'draw'} data-on={(section === 'create' && viewMode === 'draw') || undefined} onClick={() => { setSection('create'); setViewMode(viewMode === 'draw' ? 'generate' : 'draw'); }}><i style={{ background: 'var(--dk-bar-4)', color: 'var(--dk-on-bar-4)' }} aria-hidden><Brush size={20} strokeWidth={2.25} /></i><span>drawing</span><span>canvas</span></button>
      </div>
    </section>
    {(notice || error) && <DeskWin title="note.txt" tilt={0} className="dk-bpop" style={{ ['--dk-bar' as string]: 'var(--dk-button)', ['--dk-on-bar' as string]: 'var(--dk-on-button)' }}><p role="status" className="dk-bline" style={{ whiteSpace: 'pre-wrap' }}>{notice || error}</p></DeskWin>}
  </> : null;
  const firstShapes = SIZE_PRESETS.slice(0, 5);
  const shapeShown = moreShapes || !firstShapes.some(s => s.value === size) ? SIZE_PRESETS : firstShapes;
  const deskCreate = desk ? <>
    <DeskWin title="scene.txt" right="what are we making?" style={{ ['--dk-bar' as string]: 'var(--dk-button)', ['--dk-on-bar' as string]: 'var(--dk-on-button)' }}>
      <textarea id="bytelight-studio-prompt" className="dk-jbody dk-lpage dk-lpaper dk-spaper" maxLength={4000} value={prompt} onChange={e => { setPrompt(e.target.value); setSuggestion(''); }} placeholder="Describe the scene. Your saved style stays separate." aria-label="Scene prompt" />
      <div className="dk-ltools dk-ltools-top">
        <button type="button" className="dk-jbtn" aria-pressed={gameOpen} onClick={() => setGameOpen(v => !v)}><Dices size={13} aria-hidden /> prompt game</button>
        <button type="button" className="dk-jbtn" disabled={enhancing || !prompt.trim()} onClick={enhance}>{enhancing ? 'polishing…' : <><Sparkles size={13} aria-hidden /> polish it</>}</button>
      </div>
    </DeskWin>
    {suggestion && <DeskWin title="suggestion.txt" right="yours is unchanged" slot={3} tilt={1} className="dk-bpop dk-bpop-right dk-swide">
      <p className="dk-bline" style={{ whiteSpace: 'pre-wrap' }}>{suggestion}</p>
      <div className="dk-ltools dk-ltools-top"><button type="button" className="dk-jbtn" onClick={() => setSuggestion('')}>dismiss</button><button type="button" className="dk-lbig dk-ssmall" onClick={() => { setPrompt(suggestion); setSuggestion(''); }}>use it</button></div>
    </DeskWin>}
    {gameOpen && <DeskWin title="prompt_game.exe" right={<button type="button" className="dk-nx" aria-label="Close the prompt game" onClick={() => setGameOpen(false)}>✕</button>} slot={5} tilt={0}>
      <PromptGamePanel open colors={colors} styleId={styleId} onUse={p => { setPrompt(p); setSuggestion(''); setGameOpen(false); }} />
    </DeskWin>}
    <DeskWin title="style.cfg" right={`chat default: ${defaultStyle?.title ?? 'none'}`} slot={2}>
      <div className="dk-lrow dk-sscroll">
        <button type="button" className="dk-lchip" data-on={!styleId || undefined} aria-pressed={!styleId} onClick={() => setStyleId('')}>no style</button>
        {library.styles.map(s => <button key={s.id} type="button" className="dk-lchip" data-on={styleId === s.id || undefined} aria-pressed={styleId === s.id} onClick={() => setStyleId(s.id)}>{s.title}{s.id === library.defaultChatStyleId && <Star size={11} className="fill-current" aria-label="chat default" />}</button>)}
      </div>
      {selectedStyle && <>
        {selectedStyle.references.length > 0 && <div className="dk-sthumbs">{selectedStyle.references.map((r, i) => <img key={r.id} src={r.url} alt={`Style reference ${i + 1}`} />)}</div>}
        <p className="dk-sprompt">{selectedStyle.prompt}</p>
      </>}
      <div className="dk-ltools dk-ltools-top">
        <button type="button" className="dk-jbtn" onClick={() => go('styles')}>manage styles</button>
        <button type="button" className="dk-jbtn" disabled={!selectedStyle} aria-pressed={!!styleId && library.defaultChatStyleId === styleId} onClick={star}>{styleId && library.defaultChatStyleId === styleId ? <><Star size={13} className="fill-current" aria-hidden /> chat default</> : <><Star size={13} aria-hidden /> make chat default</>}</button>
      </div>
    </DeskWin>
    <DeskWin title="shape.cfg" right={size === 'custom' ? `${customWidth}×${customHeight}` : SIZE_PRESETS.find(s => s.value === size)?.dims} slot={4}>
      <div className="dk-lrow">
        {shapeShown.map(s => { const o = shapeOutline(s.dims); return <button key={s.value} type="button" className="dk-lchip" data-on={size === s.value || undefined} aria-pressed={size === s.value} onClick={() => setSize(s.value as typeof size)}><span className="dk-sshape">{o && <i style={{ width: o.width, height: o.height }} aria-hidden />}{s.label.toLowerCase()}</span></button>; })}
        {shapeShown.length < SIZE_PRESETS.length && <button type="button" className="dk-lchip" onClick={() => setMoreShapes(true)}>more ▾</button>}
      </div>
      {size === 'custom' && <div className="dk-lrow"><span className="dk-lkey">width</span><input type="number" min={256} max={2048} className="dk-lfield" value={customWidth} onChange={e => setCustomWidth(Number(e.target.value))} aria-label="Width" /><span className="dk-lkey">height</span><input type="number" min={256} max={2048} className="dk-lfield" value={customHeight} onChange={e => setCustomHeight(Number(e.target.value))} aria-label="Height" /></div>}
      <div className="dk-lrow"><span className="dk-lkey">model</span><select className="dk-lfield dk-sselect" value={imageModelId} onChange={e => setImageModelId(e.target.value)} aria-label="Image model">{settings?.models.map(m => <option key={m.id} value={m.id} disabled={m.metered && (!settings.allowMeteredImages || !settings.settings.hasOpenRouterKey)}>{m.label}{m.metered ? ' · paid via OpenRouter' : ''}</option>) ?? <option value="subscription-auto">ChatGPT subscription · automatic</option>}</select>
        {selectedModel?.metered && <small className="dk-phint">Uses your OpenRouter credits. This one costs money per picture.</small>}</div>
    </DeskWin>
    <DeskWin title="cast.cfg" right={`${refCount} / 16 references`} slot={1}>
      {drawers.length === 0 && <p className="dk-bline dk-bquiet">nobody saved yet. tap manage people.</p>}
      {drawers.map(d => {
        const mode = writtenSlugs.includes(d.slug) ? 'description' : selectedSubjects.includes(d.slug) ? 'photos' : 'none';
        return <div key={d.slug} className="dk-swho">
          <span className="dk-swho-top">{d.refs[0] ? <img className="dk-nface" src={thumbSrc(d.refs[0].url, 256)} alt="" /> : <i className="dk-nface" aria-hidden>{d.label.slice(0, 1).toUpperCase()}</i>}<b>{d.label}</b>
            <span className="dk-stri" role="group" aria-label={`How ${d.label} is described`}>{([{ id: 'none', label: 'none' }, { id: 'description', label: 'words' }, { id: 'photos', label: `photos · ${d.refs.length}` }] as const).map(option => <button key={option.id} type="button" aria-pressed={mode === option.id} data-on={mode === option.id || undefined} onClick={() => chooseSubjectMode(d.slug, option.id)}>{option.label}</button>)}</span></span>
          {mode === 'description' && (galleryDescriptions.some(ref => ref.slug === d.slug)
            ? <small>using the words from this gallery setup. tap words again to use what's saved now.</small>
            : !d.description && <small>no words saved for {d.label}. <button type="button" onClick={() => setViewMode('refs')}>open their drawer</button></small>)}
          {mode === 'photos' && !d.refs.length && <small>no saved photos for {d.label}. add some under manage people, or use words.</small>}
        </div>;
      })}
      {oneOffRefs.map(r => <div key={r.token} className="dk-lrow"><span className="dk-ppeer dk-sone">{r.name}</span><button type="button" className="dk-jbtn" aria-label={`Remove ${r.name}`} onClick={() => setOneOffRefs(oneOffRefs.filter(x => x.token !== r.token))}>remove</button></div>)}
      {refCount > 16 && <p role="alert" className="dk-bline dk-bquiet">too many references. remove some; none will be silently dropped.</p>}
      <input ref={uploadInput} type="file" accept="image/*" multiple hidden onChange={e => { void addOneOffRefs(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      <div className="dk-ltools dk-ltools-top">
        <button type="button" className="dk-jbtn" disabled={oneOffRefs.length >= 4} onClick={() => uploadInput.current?.click()}>+ one-off · {oneOffRefs.length}/4</button>
        <button type="button" className="dk-jbtn" onClick={() => setViewMode('refs')}>manage people</button>
      </div>
    </DeskWin>
    <div className="dk-sgen">
      <button type="button" className="dk-jbtn" disabled={previewBusy || !prompt.trim() || missingDescription} onClick={showPreview}>{previewBusy ? '…' : preview ? 'hide preview' : 'preview'}</button>
      <button type="button" className="dk-lbig" disabled={busy || !prompt.trim() || missingDescription || refCount > 16 || settings?.settings.enabled === false} onClick={generate}>{busy ? 'SENDING…' : `GENERATE${selectedModel?.metered ? ' · PAID' : ''} ▸`}</button>
    </div>
    {settings?.settings.enabled === false && <div className="dk-nlabel"><span /><span>image generation is off. turn it on in settings.</span></div>}
    {missingDescription && <div className="dk-nlabel"><span /><span>someone on "words" has no words saved yet.</span></div>}
    {preview && <DeskWin title="request_preview.txt" right="what gets sent" slot={3} className="dk-bsmall">
      <p className="dk-bline dk-spreview">{previewText}<small>{selectedModel?.label ?? imageModelId} · shape: {size === 'custom' ? `${customWidth} × ${customHeight}` : size} · {refCount} reference images. Style images first, then people's photos, then one-offs.</small></p>
      {photoSubjects.some(d => d.refs.length > 0) && <div className="dk-sthumbs">{photoSubjects.flatMap(d => d.refs.map(r => <img key={`${d.slug}-${r.filename}`} src={r.url} alt={`${d.label}: ${r.filename}`} />))}</div>}
    </DeskWin>}
    {activeJobs.length > 0 && <DeskWin title="queue.txt" right={`${activeJobs.length} painting`} tilt={0} className="dk-bpop dk-swide" style={{ ['--dk-bar' as string]: 'var(--dk-button)', ['--dk-on-bar' as string]: 'var(--dk-on-button)' }}>
      {activeJobs.map(job => <p key={job.id} className="dk-bline dk-squeue"><Hourglass size={13} className="dk-inl" aria-hidden /> {job.status}: {job.prompt}</p>)}
    </DeskWin>}
    {currentImage && <DeskWin title={currentImage.mediaType === 'video' ? 'latest.mp4' : 'latest.png'} slot={3}>
      <div className="dk-spic">{currentImage.mediaType === 'video' ? <video src={currentImage.src} controls /> : <ZoomableImage src={currentImage.src} alt={currentImage.sourcePrompt || currentImage.prompt} className="max-h-[65vh] w-full object-contain" />}</div>
      <div className="dk-ltools dk-ltools-top">
        {currentImage.mediaType !== 'video' ? <button type="button" className="dk-jbtn" onClick={() => { state.resetEditState(); setViewMode('edit'); }}>edit · crop, rotate, color</button> : <span />}
        <button type="button" className="dk-lbig dk-ssmall" onClick={() => handleDownload(currentImage)}>download</button>
      </div>
    </DeskWin>}
    <div className="dk-nlabel"><span>recent</span><button type="button" className="dk-slink" onClick={() => go('gallery')}>open gallery ▸</button></div>
    {history.length === 0 ? <p className="dk-nempty">the gallery is waiting for its first picture.</p> : <div className="dk-sfilm">
      {history.slice(0, 30).map((image, i) => <button key={image.id} type="button" data-on={currentImage?.id === image.id || undefined} data-tilt={i % 4} aria-label={`Open recent creation ${image.prompt || image.id}`} onClick={() => setCurrentImage(image)}>
        {image.mediaType === 'video' ? <video src={image.src} muted playsInline preload="metadata" /> : <img src={thumbSrc(image.src, 256)} alt="" loading="lazy" />}
      </button>)}
    </div>}
  </> : null;
  const nav = <div className={cn(panel, 'space-y-3')}>
    <div className="flex items-center gap-2"><button aria-label="Close Studio" onClick={onClose} className="p-2 -ml-2 rounded-xl"><ChevronLeft className="h-5 w-5" /></button><Palette className="h-5 w-5" style={{ color: colors.accent }} /><h1 className="font-semibold flex-1">Art Studio</h1><button aria-label="Manage subject references" onClick={() => { setSection('create'); setViewMode(viewMode === 'refs' ? 'generate' : 'refs'); }} className="p-2 rounded-xl"><Users className="h-5 w-5" /></button><button aria-label="Studio settings" onClick={() => { setSection('create'); setViewMode(viewMode === 'settings' ? 'generate' : 'settings'); }} className="p-2 rounded-xl"><Settings className="h-5 w-5" /></button></div>
    <SegmentedControl colors={colors} options={[{ value: 'create', label: 'Create' }, { value: 'gallery', label: 'Gallery' }, { value: 'styles', label: 'My Styles' }]} value={section} onChange={go} />
    <div className="grid grid-cols-2 gap-2">{([{ id: 'face', label: 'Face Transplant' }, { id: 'smash', label: 'Smash & Mash' }, { id: 'spellbook', label: 'Spellbook' }] as const).map(tool => <button key={tool.id} aria-pressed={section === tool.id} onClick={() => go(tool.id)} className={cn('rounded-xl border px-3 py-2 text-xs font-medium', colors.panelBorder)} style={section === tool.id ? { backgroundColor: colors.accent, color: 'var(--bytelight-on-accent)' } : {}}>{tool.label}</button>)}<button className={cn('rounded-xl border px-3 py-2 text-xs font-medium', colors.panelBorder)} aria-pressed={section === 'create' && viewMode === 'draw'} onClick={() => { setSection('create'); setViewMode(viewMode === 'draw' ? 'generate' : 'draw'); }}>Drawing canvas</button></div>
    {(notice || error) && <p role="status" className="text-sm whitespace-pre-wrap">{notice || error}</p>}
  </div>;
  return <div className={cn('relative flex h-full min-h-0 flex-col overflow-hidden', colors.textMain, desk && 'dk dk-quests dk-studio')}>
    {desk && <div className="dk-grid-paper" aria-hidden />}
    {section === 'gallery' ? <StudioGalleryView topSlot={deskNav ?? nav} colors={colors} themeMode={themeMode} drawers={drawers} folders={folders} setFolders={setFolders} onUsePrompt={image => usePrompt(image, false)} onReuseSetup={image => usePrompt(image, true)} onDownload={handleDownload} onPrepareDownload={prepareDownload} onGalleryChanged={reloadRecent} onJumpToMessage={onJumpToMessage} /> : section === 'spellbook' ? <SpellbookPanel active colors={colors} themeMode={themeMode} topSlot={deskNav ?? nav} /> : <div className={desk ? 'dk-apps-scroll bytelight-app-body' : 'min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(var(--sab)+1rem)] space-y-4'} style={desk ? undefined : { paddingTop: 'calc(var(--sat) + 1rem)' }}>
      {deskNav ?? nav}
      <div hidden={section !== 'face'}><StudioTransformPanel colors={colors} themeMode={themeMode} kind="face-transplant" settings={settings} imageModelId={imageModelId} onModelChange={setImageModelId} onDownload={handleDownload} onPrepareDownload={prepareDownload} /></div>
      <div hidden={section !== 'smash'}><StudioTransformPanel colors={colors} themeMode={themeMode} kind="smash" settings={settings} imageModelId={imageModelId} onModelChange={setImageModelId} onDownload={handleDownload} onPrepareDownload={prepareDownload} /></div>
      {section === 'styles' ? <MyStylesPanel colors={colors} library={library} reload={reloadLibrary} /> : section === 'face' || section === 'smash' ? null : viewMode === 'refs' ? <RefsPanel
        colors={colors} themeMode={themeMode} drawers={drawers} uploadingFor={uploadingFor}
        refInputRefs={refInputRefs} handleRefFileChange={handleRefFileChange} deleteRefImage={deleteRefImage}
        renameDrawer={renameDrawer} saveDescription={state.saveDescription} deleteDrawer={deleteDrawer} newDrawerName={newDrawerName}
        setNewDrawerName={setNewDrawerName} createDrawer={createDrawer} creatingDrawer={creatingDrawer} error={error}
      /> : viewMode === 'settings' ? <StudioSettingsPanel colors={colors} themeMode={themeMode} onSettingsChanged={reloadSettings} /> : viewMode === 'draw' ? <div className={desk ? 'dk-draw-wrap' : 'h-[32rem] flex flex-col'}><DrawingCanvas
        colors={colors} themeMode={themeMode} canvasRef={state.canvasRef} drawTool={state.drawTool} setDrawTool={state.setDrawTool}
        drawColor={state.drawColor} setDrawColor={state.setDrawColor} brushSize={state.brushSize} setBrushSize={state.setBrushSize}
        drawHistory={state.drawHistory} startDrawing={state.startDrawing} draw={state.draw} stopDrawing={state.stopDrawing}
        undoDraw={state.undoDraw} clearCanvas={state.clearCanvas} sketchToReference={state.sketchToReference}
        sendingSketch={state.sendingSketch} referenceDrawerLabel={drawers[0]?.label} error={error}
      /></div> : viewMode === 'edit' && currentImage ? <div className={desk ? 'dk-edit-wrap' : 'h-[36rem] flex flex-col gap-3'}><EditPanel
        colors={colors} themeMode={themeMode} currentImage={currentImage} crop={state.crop} setCrop={state.setCrop}
        zoom={state.zoom} setZoom={state.setZoom} rotation={state.rotation} setRotation={state.setRotation}
        brightness={state.brightness} setBrightness={state.setBrightness} contrast={state.contrast} setContrast={state.setContrast}
        hue={state.hue} setHue={state.setHue} cropAspect={state.cropAspect} setCropAspect={state.setCropAspect}
        onCropComplete={state.onCropComplete} resetEditState={state.resetEditState}
      />{desk ? <div className="dk-sgen"><button type="button" className="dk-jbtn" onClick={() => setViewMode('generate')}>back to create</button><button type="button" className="dk-lbig" onClick={state.applyEdits}>APPLY EDITS ▸</button></div> : <div className="flex gap-2"><Button colors={colors} onClick={state.applyEdits}>Apply edits</Button><Button colors={colors} onClick={() => setViewMode('generate')}>Back to Create</Button></div>}</div> : desk ? deskCreate : <>
        <section className={cn(panel, 'space-y-4')}>
          <label className="block text-xs font-medium">OpenAI image model<select className={cn(field, 'mt-1')} value={imageModelId} onChange={e => setImageModelId(e.target.value)}>{settings?.models.map(m => <option key={m.id} value={m.id} disabled={m.metered && (!settings.allowMeteredImages || !settings.settings.hasOpenRouterKey)}>{m.label}{m.metered ? ' · paid via OpenRouter' : ''}</option>) ?? <option value="subscription-auto">ChatGPT subscription · automatic image model</option>}</select></label>
          <p className={cn('text-xs leading-relaxed', colors.textMuted)}>{selectedModel?.metered ? 'Uses your existing OpenRouter connection and credits. No separate OpenAI key is needed.' : 'Uses the existing ChatGPT subscription connection. It chooses its image model automatically. Enable paid OpenRouter image models in Settings to choose a specific image model.'}</p>
          <div><label htmlFor="studio-saved-style" className="text-xs font-medium">Saved style</label><div className="flex gap-2 mt-1"><select id="studio-saved-style" className={cn(field, 'min-w-0 flex-1')} value={styleId} onChange={e => setStyleId(e.target.value)}><option value="">No style</option>{library.styles.map(s => <option key={s.id} value={s.id}>{s.title}{s.id === library.defaultChatStyleId ? ' ★' : ''}</option>)}</select><button className={cn('rounded-xl border px-3 disabled:opacity-30', colors.panelBorder)} disabled={!selectedStyle} aria-label={library.defaultChatStyleId === styleId ? 'Clear chat default style' : 'Make selected style the chat default'} aria-pressed={!!styleId && library.defaultChatStyleId === styleId} onClick={star} style={{ color: library.defaultChatStyleId === styleId && styleId ? colors.accent : undefined }}><Star className={cn('h-5 w-5', styleId && library.defaultChatStyleId === styleId && 'fill-current')} /></button></div><p className={cn('text-xs mt-2', colors.textMuted)}>Chat default: {defaultStyle?.title ?? 'no saved style'}. <button className="underline" onClick={() => go('styles')}>Manage styles</button></p></div>
          {selectedStyle && <div className="space-y-2"><p className={cn('text-xs whitespace-pre-wrap line-clamp-3', colors.textMuted)}>{selectedStyle.prompt}</p><div className="flex gap-2 overflow-x-auto">{selectedStyle.references.map((r, i) => <img key={r.id} src={r.url} alt={`Style reference ${i + 1}`} className="h-14 w-14 shrink-0 rounded-xl object-cover" />)}</div></div>}
          <label className="block text-xs font-medium">Scene prompt<textarea id="bytelight-studio-prompt" className={cn(field, 'mt-1 min-h-28')} maxLength={4000} value={prompt} onChange={e => { setPrompt(e.target.value); setSuggestion(''); }} placeholder="What are we making? Describe the scene; your saved style stays separate." /></label>
          <Button colors={colors} disabled={enhancing || !prompt.trim()} onClick={enhance}>{enhancing ? <Loader2 className="inline h-4 w-4 animate-spin mr-1" /> : <Sparkles className="inline h-4 w-4 mr-1" />}Suggest a polished prompt</Button>
          {suggestion && <div className={cn('rounded-xl border p-3 space-y-2', colors.panelBorder)}><p className="text-xs font-semibold">Suggestion · your original is unchanged</p><p className="text-sm whitespace-pre-wrap">{suggestion}</p><div className="flex gap-2"><Button colors={colors} onClick={() => { setPrompt(suggestion); setSuggestion(''); }}>Use suggestion</Button><Button colors={colors} onClick={() => setSuggestion('')}>Dismiss</Button></div></div>}
          <div className="grid grid-cols-2 gap-3"><label className="text-xs font-medium">Image shape<select className={cn(field, 'mt-1')} value={size} onChange={e => setSize(e.target.value as typeof size)}>{SIZE_PRESETS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label><div className="text-xs self-end pb-3">{refCount}/16 reference images</div></div>
          {size === 'custom' && <div className="flex gap-2"><label className="min-w-0 flex-1 text-xs">Width<input type="number" min={256} max={2048} className={field} value={customWidth} onChange={e => setCustomWidth(Number(e.target.value))} /></label><label className="min-w-0 flex-1 text-xs">Height<input type="number" min={256} max={2048} className={field} value={customHeight} onChange={e => setCustomHeight(Number(e.target.value))} /></label></div>}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-medium">Subject references</h2><button type="button" className="text-xs underline px-2 py-2" onClick={() => setViewMode('refs')}>Add or manage people</button></div>
            <p className={cn('text-xs', colors.textMuted)}>Choose Description or Photos for each person. Edit what’s saved in their reference drawer.</p>
            {drawers.map(d => {
              const mode = writtenSlugs.includes(d.slug) ? 'description' : selectedSubjects.includes(d.slug) ? 'photos' : 'none';
              return <fieldset key={d.slug} className={cn('min-w-0 rounded-xl border px-3 pb-3', colors.panelBorder)}>
                <legend className="px-1 text-xs font-medium">{d.emoji} {d.label}</legend>
                <div className="flex flex-wrap gap-2">{([{ id: 'none', label: 'None' }, { id: 'description', label: 'Description' }, { id: 'photos', label: `Photos · ${d.refs.length}` }] as const).map(option => <button key={option.id} type="button" aria-pressed={mode === option.id} onClick={() => chooseSubjectMode(d.slug, option.id)} className={cn('min-h-10 rounded-xl border px-3 text-xs', colors.panelBorder)} style={mode === option.id ? { backgroundColor: colors.accent, color: 'var(--bytelight-on-accent)' } : {}}>{option.label}</button>)}</div>
                {mode === 'description' && (galleryDescriptions.some(ref => ref.slug === d.slug)
                  ? <p className={cn('mt-2 text-xs', colors.textMuted)}>Using the description from this gallery setup. Tap Description again to use the drawer’s current text.</p>
                  : !d.description && <p className={cn('mt-2 text-xs', colors.textMuted)}>No description saved. <button type="button" className="underline" onClick={() => setViewMode('refs')}>Open reference drawers</button></p>)}
                {mode === 'photos' && !d.refs.length && <p className={cn('mt-2 text-xs', colors.textMuted)}>No saved photos for {d.label}. Add photos under Manage people, or use a description.</p>}
              </fieldset>;
            })}
            {missingDescription && <p className={cn('text-xs', colors.textMuted)}>Save the missing description in its drawer, or choose Photos or None.</p>}
          </div>
          <input ref={uploadInput} type="file" accept="image/*" multiple hidden onChange={e => { void addOneOffRefs(Array.from(e.target.files ?? [])); e.target.value = ''; }} /><Button colors={colors} disabled={oneOffRefs.length >= 4} onClick={() => uploadInput.current?.click()}>Add one-off references · {oneOffRefs.length}/4</Button>
          {oneOffRefs.map(r => <div key={r.token} className="flex items-center gap-2 text-xs"><span className="truncate flex-1">{r.name}</span><button aria-label={`Remove ${r.name}`} onClick={() => setOneOffRefs(oneOffRefs.filter(x => x.token !== r.token))} className="p-2"><X className="h-4 w-4" /></button></div>)}
          {refCount > 16 && <p role="alert" className="text-xs">Too many references. Remove some; none will be silently discarded.</p>}
          <div className="flex flex-wrap gap-2"><Button colors={colors} variant="primary" size="lg" disabled={busy || !prompt.trim() || missingDescription || refCount > 16 || settings?.settings.enabled === false} onClick={generate}>{busy && <Loader2 className="inline h-4 w-4 animate-spin mr-1" />}Generate image{selectedModel?.metered ? ' · metered API' : ''}</Button><Button colors={colors} disabled={previewBusy || !prompt.trim() || missingDescription} onClick={showPreview}><Eye className="inline h-4 w-4 mr-1" />{preview ? 'Hide preview' : 'Preview request'}</Button></div>
          {settings?.settings.enabled === false && <p className={cn('text-xs', colors.textMuted)}>Image generation is off. Enable it in Studio Settings.</p>}
          {preview && <div className={cn('rounded-xl border p-3 space-y-2', colors.panelBorder)}><p className="text-xs font-semibold">Written prompt · server preview</p><p className="text-xs whitespace-pre-wrap select-text">{previewText}</p><p className={cn('text-xs', colors.textMuted)}>{selectedModel?.label ?? imageModelId} · requested shape: {size === 'custom' ? `${customWidth} × ${customHeight}` : size} · {refCount} reference images. Style images first, then subject photos, then one-offs. Provider size/quality and reference-role instructions are applied separately.</p><div className="flex gap-2 overflow-x-auto">{photoSubjects.flatMap(d => d.refs.map(r => <img key={`${d.slug}-${r.filename}`} src={r.url} alt={`${d.label}: ${r.filename}`} className="h-12 w-12 shrink-0 rounded-lg object-cover" />))}</div></div>}
        </section>
        <PromptGamePanel colors={colors} styleId={styleId} onUse={p => { setPrompt(p); setSuggestion(''); }} />
        {activeJobs.length > 0 && <div className={cn(panel, 'space-y-2')}><h2 className="text-sm font-semibold">Generation queue</h2>{activeJobs.map(job => <p key={job.id} className="text-xs truncate"><Loader2 className="inline h-3 w-3 animate-spin mr-2" />{job.status}: {job.prompt}</p>)}</div>}
        {currentImage && <div className={cn(panel, 'space-y-3')}><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Latest result</h2><Button colors={colors} onClick={() => handleDownload(currentImage)}><Download className="inline h-4 w-4 mr-1" />Download</Button></div>{currentImage.mediaType === 'video' ? <video src={currentImage.src} controls className="max-h-96 w-full rounded-xl" /> : <ZoomableImage src={currentImage.src} alt={currentImage.sourcePrompt || currentImage.prompt} className="max-h-[65vh] w-full rounded-xl object-contain" />}</div>}
        {currentImage && currentImage.mediaType !== 'video' && <Button colors={colors} onClick={() => { state.resetEditState(); setViewMode('edit'); }}>Edit result · crop, rotate and color</Button>}
        <RecentGalleryRail colors={colors} images={history} currentImage={currentImage} onSelect={setCurrentImage} onOpenGallery={() => go('gallery')} />
      </>}
    </div>}
    {desk && <DeskTaskbar apps={desk.dockApps.slice(0, 4)} active={desk.active} onOpenApp={desk.onOpenApp} onStart={desk.onStart} onHome={desk.onHome} badge={desk.badge} />}
  </div>;
}
