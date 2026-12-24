import React, { useRef, useState } from 'react';
import { ImagePlus, X, Copy, Check, PenLine, KeyRound, Stamp, Ticket, ListChecks, Camera } from 'lucide-react';
import { shelfCheckLine, slipFacts, type ShelfSlip, type TitleIdea, counterLine, orderFootLine, orderUrl, shipByTag, draftPictureLine, shelfKindWord, shelfLine, shopCount, shopDoor, shopNeedle, shopPrice, shopQuantity, shopStrengthWord, shopTag, numbersDial, tagHeat, tagHeatWord, NUMBERS_DIAL_AT, type TagNumbers, type DraftPicture, type ListingDraft, type ShopCounter, type SavedDraft, type ShelfItem, type ShopEtsy, type ShopLimits, BOOTH_KINDS, BOOTH_KIND_WORDS, BOOTH_NOTE_MAX, BOOTH_SCENES, BOOTH_SCENE_WORDS, boothHangLine, type BoothHang, type BoothKind, type BoothScene, type BoothShot, type BoothWait } from '../bytelight/shopkeeper';

// shopkeeper.exe, drawn. State lives in ShopkeeperApp; this only draws what it
// is handed, so tests can render every state. No capsule shapes in this room
//: signs, paper tags, tickets, stamps.

export interface ShopkeeperDeskProps {
  onClose: () => void;
  limits: ShopLimits;
  /** A plain line shown instead of the writer (not installed, not answering). */
  quiet: string | null;
  artUrl: string | null;
  onArt: (file: File | null) => void;
  words: string;
  onWords: (value: string) => void;
  writing: boolean;
  onWrite: () => void;
  trouble: string | null;
  onClearTrouble: () => void;
  draft: ListingDraft | null;
  onDraft: (next: ListingDraft) => void;
  /** Which piece was just copied, for the tick. */
  copied: 'title' | 'tags' | 'description' | 'callback' | null;
  onCopy: (what: 'title' | 'tags' | 'description' | 'callback') => void;
  /** Where she stands with Etsy. Key halves are known only as held or not. */
  etsy: ShopEtsy; glance?: string | null;
  /** Etsy's own allow page, once the house has handed it over. */
  allowUrl: string | null;
  doorBusy: boolean;
  onAllowPage: () => void;
  onDisconnect: () => void;
  /** Saving to Etsy. Her listings that are up (null while unasked), or a plain line when they could not be read. */
  shelf: ShelfItem[] | null; shelfNote: string | null;
  likeId: number | null; onLike: (id: number | null) => void;
  price: string; onPrice: (value: string) => void;
  quantity: string; onQuantity: (value: string) => void;
  saving: boolean; saved: SavedDraft | null; onSave: () => void;
  /** Which sign she is standing under. The counter only exists once the shop is connected. */
  tab?: 'writer' | 'counter' | 'shelf' | 'booth'; onTab?: (tab: 'writer' | 'counter' | 'shelf' | 'booth') => void;
  /** The mockup booth: where it is photographed, what the art is printed on, her own few words, and where a picture being taken stands. */
  scene?: BoothScene; onScene?: (scene: BoothScene) => void; kind?: BoothKind; onKind?: (kind: BoothKind) => void;
  boothNote?: string; onBoothNote?: (value: string) => void; shootWait?: BoothWait;
  /** The shots taken this visit (newest first), and the one held up. */
  shots?: BoothShot[]; shooting?: boolean; onShoot?: () => void; openShot?: number | null; onOpenShot?: (id: number | null) => void;
  onKeepShot?: (id: number) => void; onTossShot?: (id: number) => void;
  /** Which shots are on the saved draft, per shot. */
  hangs?: Record<number, BoothHang>; onHangShot?: (id: number) => void;
  /** The shelf check: her listings graded worst first (null while unasked), or a plain line when they could not be read. */
  slips?: ShelfSlip[] | null; slipsNote?: string | null; slipsBusy?: boolean; onCheckShelf?: () => void;
  /** Etsy's own title idea, per listing, once she asks for one. */
  titleIdeas?: Record<number, TitleIdea>; onAskTitle?: (listingId: number) => void; onCopyText?: (text: string) => void;
  /** Her waiting orders (null while unasked), or a plain line when they could not be read. */
  counter?: ShopCounter | null; counterNote?: string | null; counterBusy?: boolean;
  onLookAgain?: () => void; onRing?: () => void;
  /** Sales the bell rang for this visit, so their tickets stay marked after the house is told she looked. */
  newIds?: number[];
  /** Her clock, for the ship-by tags. */
  now?: number;
  /** Her tag notebook: numbers she looked up on Etsy and typed in. A plain line when it could not be read. */
  numbers?: TagNumbers; numbersNote?: string | null;
  /** She finished typing in one row: the tag, and both boxes as typed. */
  onNumber?: (tag: string, searches: string, listings: string) => void;
  hasArt: boolean; withPicture: boolean; onWithPicture: (on: boolean) => void; picture: DraftPicture; pictureWhy: string | null;
}

/** One ink drawing per scene, for its tile. */
const SCENE_INK: Record<BoothScene, React.ReactNode> = {
  paper: <><rect x="4" y="4" width="16" height="16" /><path d="M8 2.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="currentColor" stroke="none" /><path d="M17 15.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="currentColor" stroke="none" /></>,
  laptop: <><rect x="5" y="4" width="14" height="10" rx="1" /><path d="M2.5 18.5h19l-2-4.5h-15z" /></>,
  mat: <><rect x="3" y="4" width="18" height="16" rx="1" /><path d="M9 4v16M15 4v16M3 9.5h18M3 14.5h18" /></>,
  linen: <><path d="M3 8c3-3 5 3 8 0s5 3 10 0M3 13c3-3 5 3 8 0s5 3 10 0M3 18c3-3 5 3 8 0s5 3 10 0" /></>,
  surprise: <><path d="M12 3c1 5 4 8 9 9-5 1-8 4-9 9-1-5-4-8-9-9 5-1 8-4 9-9z" /></>,
};

export function ShopkeeperDesk(p: ShopkeeperDeskProps) {
  const picker = useRef<HTMLInputElement>(null);
  const [newTag, setNewTag] = useState('');
  const d = p.draft;
  const canWrite = !p.writing && !p.quiet && (!!p.artUrl || !!p.words.trim());
  const addTag = () => {
    if (!d) return;
    const tag = shopTag(newTag, p.limits.tag);
    if (!tag || d.tags.includes(tag) || d.tags.length >= p.limits.tags) return;
    p.onDraft({ ...d, tags: [...d.tags, tag] }); setNewTag('');
  };
  const door = shopDoor(p.etsy);
  const tab = p.tab === 'booth' ? 'booth' : door === 'connected' && (p.tab === 'counter' || p.tab === 'shelf') ? p.tab : 'writer';
  const boothPicker = useRef<HTMLInputElement>(null);
  const scene = p.scene ?? 'paper', kind = p.kind ?? 'sticker', shots = p.shots ?? [], hangs = p.hangs ?? {};
  const held = shots.find((shot) => shot.id === p.openShot) ?? null;
  const [openSlips, setOpenSlips] = useState<number[]>([]);
  const [copiedIdea, setCopiedIdea] = useState<number | null>(null);
  const ideas = p.titleIdeas ?? {};
  const now = p.now ?? Date.now(), newIds = p.newIds ?? p.counter?.fresh ?? [];
  const like = p.shelf?.find((l) => l.listingId === p.likeId) ?? null;
  const priceOk = shopPrice(p.price) !== null, quantityOk = shopQuantity(p.quantity) !== null;
  const canSave = !!d && !!like && priceOk && quantityOk && !p.saving && !p.saved && !!d.title.trim() && !!d.description.trim();
  const missing = !like ? 'pick a listing to copy from' : !priceOk ? 'give it a price' : !quantityOk ? 'say how many you have' : null;
  const numbers = p.numbers ?? {};
  const real = d ? numbersDial(d.tags, numbers) : null;
  const lookedUp = d ? d.tags.filter((tag) => numbers[tag]).length : 0;
  const rowDone = (e: React.FocusEvent<HTMLInputElement>, tag: string) => {
    const boxes = e.currentTarget.closest('.dk-shop-ledger-row')?.querySelectorAll('input');
    if (boxes && boxes.length === 2) p.onNumber?.(tag, boxes[0].value, boxes[1].value);
  };
  const stamp = (what: 'title' | 'tags' | 'description' | 'callback', label: string) => (
    <button type="button" className="dk-shop-stamp" data-done={p.copied === what ? '' : undefined} onClick={() => p.onCopy(what)}>
      {p.copied === what ? <Check size={14} strokeWidth={2.6} aria-hidden /> : <Copy size={14} strokeWidth={2.4} aria-hidden />}{p.copied === what ? 'copied' : label}
    </button>
  );

  return (
    <>
      <div className="dk-shop-front" data-desk="">
        <div className="dk-shop-awning" aria-hidden />
        <section className="dk-win dk-shop-win" data-slot="0">
          <div className="dk-bar">
            <button type="button" className="dk-apps-back" aria-label="Back from the shop" onClick={p.onClose}>◂</button>
            <span className="dk-bar-title">shopkeeper.exe</span>
            <span className="dk-dots" aria-hidden><i /><i /><i /></span>
          </div>
          <p className="dk-shop-sub">the back room</p>
          <div className="dk-shop-signs">
            <button type="button" className="dk-shop-sign" data-on={tab === 'writer' ? '' : undefined} aria-pressed={tab === 'writer'} onClick={() => p.onTab?.('writer')}><PenLine size={14} strokeWidth={2.4} aria-hidden />writer</button>
            {door === 'connected' && <button type="button" className="dk-shop-sign dk-shop-sign-b" data-on={tab === 'counter' ? '' : undefined} aria-pressed={tab === 'counter'} onClick={() => p.onTab?.('counter')}><Ticket size={14} strokeWidth={2.4} aria-hidden />counter{newIds.length > 0 && <b className="dk-shop-sign-new">{newIds.length}</b>}</button>}
            {door === 'connected' && <button type="button" className="dk-shop-sign dk-shop-sign-c" data-on={tab === 'shelf' ? '' : undefined} aria-pressed={tab === 'shelf'} onClick={() => p.onTab?.('shelf')}><ListChecks size={14} strokeWidth={2.4} aria-hidden />shelf</button>}
            <button type="button" className="dk-shop-sign dk-shop-sign-d" data-on={tab === 'booth' ? '' : undefined} aria-pressed={tab === 'booth'} onClick={() => p.onTab?.('booth')}><Camera size={14} strokeWidth={2.4} aria-hidden />booth</button>
          </div>
        </section>
      </div>

      {tab === 'counter' && (
        <section className="dk-win dk-shop-win" data-slot="2" data-desk="">
          <div className="dk-bar"><span className="dk-bar-title">orders.tkt</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
          <div className="dk-shop-pad">
            <div className="dk-shop-bellrow">
              <button type="button" className="dk-shop-bell" aria-label="Ring the shop bell" onClick={p.onRing}><i aria-hidden /></button>
              <p className="dk-shop-note" role="status">{p.counter ? <b>{counterLine({ orders: p.counter.orders, fresh: newIds })}</b> : p.counterNote ?? 'asking Etsy for your orders…'}{p.counter && p.counterNote ? <><br />{p.counterNote}</> : null}</p>
            </div>
            {p.counter?.orders.map((order) => {
              const tag = shipByTag(order.shipBy, now), isNew = newIds.includes(order.receiptId), foot = orderFootLine(order);
              return (
                <article key={order.receiptId} className="dk-shop-ticket" data-new={isNew ? '' : undefined}>
                  <div className="dk-shop-ticket-top"><span className="dk-shop-shipby" data-urgency={tag.urgency}>{tag.word}</span>{isNew && <span className="dk-shop-newmark">new</span>}</div>
                  <ul>{order.items.map((item, n) => <li key={n}><b>{item.quantity} ×</b> {item.title}{item.digital ? <i> · download, already sent</i> : null}</li>)}</ul>
                  <div className="dk-shop-row">{foot ? <span className="dk-shop-count">{foot}</span> : <span />}<a className="dk-shop-stamp" href={orderUrl(order.receiptId)} target="_blank" rel="noopener noreferrer">open on Etsy</a></div>
                </article>
              );
            })}
            <div className="dk-shop-row"><span className="dk-shop-count">the house looks at 9, 2 and 7</span><button type="button" className="dk-shop-stamp" disabled={p.counterBusy} onClick={p.onLookAgain}>{p.counterBusy ? 'looking…' : 'look again'}</button></div>
            <p className="dk-shop-foot">It only looks. Buying the label and marking it shipped happen on Etsy. A new paid order rings your phone, downloads too. Tap the bell to hear it.</p>
          </div>
        </section>
      )}

      {tab === 'shelf' && (
        <section className="dk-win dk-shop-win" data-slot="2" data-desk="">
          <div className="dk-bar"><span className="dk-bar-title">shelf_check.txt</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
          <div className="dk-shop-pad">
            <p className="dk-shop-note" role="status">{p.slips ? <b>{shelfCheckLine(p.slips)}</b> : p.slipsNote ?? 'reading your whole shelf…'}{p.slips && p.slipsNote ? <><br />{p.slipsNote}</> : null}</p>
            {p.slips?.map((slip) => {
              const open = openSlips.includes(slip.listingId), idea = ideas[slip.listingId], facts = slipFacts(slip);
              return (
                <article key={slip.listingId} className="dk-shop-ticket dk-shop-slip" data-grade={slip.grade}>
                  <div className="dk-shop-slip-top">
                    <span className="dk-shop-mark" data-grade={slip.grade} aria-label={`${slip.score} out of 100, ${slip.grade}`}><b>{slip.score}</b><i>{slip.grade}</i></span>
                    {slip.thumb && <img className="dk-shop-slip-pic" src={slip.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false} />}
                    <h4>{slip.title}</h4>
                  </div>
                  {slip.fix
                    ? <p className="dk-shop-fix"><i>fix this first</i>{slip.fix}</p>
                    : <p className="dk-shop-fix" data-clean=""><i>nothing to fix</i>It does everything Etsy asks. Leave it alone.</p>}
                  {slip.also.length > 0 && (
                    <button type="button" className="dk-shop-more" aria-expanded={open} onClick={() => setOpenSlips(open ? openSlips.filter((id) => id !== slip.listingId) : [...openSlips, slip.listingId])}>
                      {open ? '▾' : '▸'} and {slip.also.length} smaller thing{slip.also.length === 1 ? '' : 's'}
                    </button>
                  )}
                  {open && <ul className="dk-shop-also">{slip.also.map((line, n) => <li key={n}>{line}</li>)}</ul>}
                  {idea?.state === 'got' && (
                    <div className="dk-shop-idea">
                      <i>Etsy's own title idea</i>
                      <p>{idea.text}</p>
                      <button type="button" className="dk-shop-stamp" data-done={copiedIdea === slip.listingId ? '' : undefined} onClick={() => { p.onCopyText?.(idea.text); setCopiedIdea(slip.listingId); }}>
                        {copiedIdea === slip.listingId ? <Check size={14} strokeWidth={2.6} aria-hidden /> : <Copy size={14} strokeWidth={2.4} aria-hidden />}{copiedIdea === slip.listingId ? 'copied' : 'copy it'}
                      </button>
                    </div>
                  )}
                  {idea?.state === 'none' && <p className="dk-shop-count">Etsy has no title idea for this one.</p>}
                  {idea?.state === 'failed' && <p className="dk-shop-count">{idea.why}</p>}
                  {facts && <p className="dk-shop-count dk-shop-slip-facts">{facts}</p>}
                  <div className="dk-shop-row">
                    {!idea || idea.state === 'asking' || idea.state === 'failed'
                      ? <button type="button" className="dk-shop-stamp" disabled={idea?.state === 'asking'} onClick={() => p.onAskTitle?.(slip.listingId)}>{idea?.state === 'asking' ? 'asking Etsy…' : 'ask Etsy for a title'}</button>
                      : <span />}
                    <a className="dk-shop-stamp" href={slip.editUrl} target="_blank" rel="noopener noreferrer">fix it on Etsy</a>
                  </div>
                </article>
              );
            })}
            <div className="dk-shop-row"><span className="dk-shop-count">checked when you ask, never on its own</span><button type="button" className="dk-shop-stamp" disabled={p.slipsBusy} onClick={p.onCheckShelf}>{p.slipsBusy ? 'checking…' : 'check again'}</button></div>
            <p className="dk-shop-foot">The rules are Etsy's own, from its Seller Handbook: all 13 tags, phrases over single words, a title under 15 words, photos, a video. How many points each one costs, and asking for 5 photos, are the house's rule of thumb. It only reads. Fixing happens on Etsy, by you.</p>
          </div>
        </section>
      )}

      {tab === 'booth' && (
        <section className="dk-win dk-shop-win" data-slot="1" data-desk="">
          <div className="dk-bar"><span className="dk-bar-title">mockup_booth.png</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
          {p.quiet ? <p className="dk-shop-quiet">{p.quiet}</p> : (
            <div className="dk-shop-pad">
              <div className="dk-shop-easel">
                <div className="dk-shop-frame" data-full={p.artUrl ? '' : undefined}>
                  {p.artUrl
                    ? <><img src={p.artUrl} alt="The art you set down" draggable={false} /><button type="button" className="dk-shop-frame-x" aria-label="Take the art back" disabled={p.shooting} onClick={() => p.onArt(null)}><X size={14} strokeWidth={2.6} aria-hidden /></button></>
                    : <button type="button" className="dk-shop-frame-pick" disabled={p.shooting} onClick={() => boothPicker.current?.click()}><ImagePlus size={24} strokeWidth={2.2} aria-hidden /><span>set your art here</span></button>}
                </div>
                <p className="dk-shop-note dk-shop-booth-vow">Set down the flat art, the file itself. The picture maker turns it into a real-looking photo of the finished thing. It's the same art as on the writer's easel.</p>
                <input ref={boothPicker} type="file" accept="image/*" hidden data-testid="booth-picker" onChange={(e) => { const file = e.currentTarget.files?.[0] ?? null; e.currentTarget.value = ''; if (file) p.onArt(file); }} />
              </div>
              <h3 className="dk-shop-lab">it's a</h3>
              <div className="dk-shop-kinds">
                {BOOTH_KINDS.map((name) => (
                  <button type="button" key={name} className="dk-shop-kind" data-on={kind === name ? '' : undefined} aria-pressed={kind === name} disabled={p.shooting} onClick={() => p.onKind?.(name)}>{BOOTH_KIND_WORDS[name]}</button>
                ))}
              </div>
              <h3 className="dk-shop-lab">photograph it on</h3>
              <div className="dk-shop-scenes">
                {BOOTH_SCENES.map((name) => (
                  <button type="button" key={name} className="dk-shop-scene" data-scene={name} data-on={scene === name ? '' : undefined} aria-pressed={scene === name} disabled={p.shooting} onClick={() => p.onScene?.(name)}>
                    <svg viewBox="0 0 24 24" aria-hidden>{SCENE_INK[name]}</svg>{BOOTH_SCENE_WORDS[name]}
                  </button>
                ))}
              </div>
              <label className="dk-shop-scrap dk-shop-booth-note">
                <i>anything else? (you can leave this empty)</i>
                <textarea value={p.boothNote ?? ''} maxLength={BOOTH_NOTE_MAX} rows={2} disabled={p.shooting} placeholder="matte finish, three of them fanned out, on a water bottle" onChange={(e) => p.onBoothNote?.(e.currentTarget.value.replace(/\n/g, ' '))} />
              </label>
              <button type="button" className="dk-shop-go" disabled={!p.artUrl || p.shooting} onClick={p.onShoot}><Camera size={16} strokeWidth={2.4} aria-hidden />{p.shooting ? (p.shootWait === 'developing' ? 'developing… a minute or two' : 'in line for the camera…') : shots.length ? 'take another ▸' : 'take the picture ▸'}</button>
              <p className="dk-shop-note">{p.shooting ? 'Stay in the shop while it develops. If you leave, the picture still lands in your Studio gallery.' : 'Every picture is dealt fresh: a different surface, different shiny things, different light. Same family, never the same twice.'}</p>
              {shots.length > 0 && (
                <>
                  <h3 className="dk-shop-lab">your strip</h3>
                  <div className="dk-shop-strip">
                    {shots.map((shot) => (
                      <button type="button" key={shot.id} className="dk-shop-shot" data-on={held?.id === shot.id ? '' : undefined} aria-pressed={held?.id === shot.id} aria-label={`Hold up the ${BOOTH_SCENE_WORDS[shot.scene]} picture`} onClick={() => p.onOpenShot?.(held?.id === shot.id ? null : shot.id)}>
                        <img src={shot.url} alt="" draggable={false} /><em>{BOOTH_SCENE_WORDS[shot.scene]}{hangs[shot.id] === 'on' ? ' ✓' : ''}</em>
                      </button>
                    ))}
                  </div>
                  <p className="dk-shop-count">tap one to hold it up · every one is also in your Studio gallery</p>
                </>
              )}
              {held && (
                <div className="dk-shop-print">
                  <img src={held.url} alt={`Your ${BOOTH_KIND_WORDS[held.kind]}, ${BOOTH_SCENE_WORDS[held.scene]}`} />
                  <p className="dk-shop-count dk-shop-print-check">He redrew your art to make this. Check the lettering and the little details against your file before you use it.</p>
                  <div className="dk-shop-row">
                    <button type="button" className="dk-shop-stamp" onClick={() => p.onTossShot?.(held.id)}>off the strip</button>
                    <button type="button" className="dk-shop-stamp" onClick={() => p.onKeepShot?.(held.id)}>save to my phone</button>
                  </div>
                  <div className="dk-shop-row">
                    <span className="dk-shop-count" role="status">{boothHangLine(hangs[held.id], !!p.saved && door === 'connected')}</span>
                    {p.saved && door === 'connected' && hangs[held.id] !== 'on' && <button type="button" className="dk-shop-stamp" disabled={hangs[held.id] === 'hanging'} onClick={() => p.onHangShot?.(held.id)}><Stamp size={14} strokeWidth={2.4} aria-hidden />hang it on the draft</button>}
                  </div>
                </div>
              )}
              <h3 className="dk-shop-lab">etsy's rule</h3>
              <div className="dk-shop-real">
                <Camera size={26} strokeWidth={2.2} aria-hidden />
                <p className="dk-shop-note">These are made pictures, not photographs. For a thing you ship, Etsy wants one real, untouched photo of the real thing in the listing too, and a made picture has to show the thing as it truly is. That real slot is yours.</p>
              </div>
              <p className="dk-shop-foot">The picture maker is the same one the Studio uses, on your own subscription, so a picture costs nothing extra. Nothing in the booth touches your shop unless you tap the hang stamp, and that only adds a photo to a draft.</p>
            </div>
          )}
        </section>
      )}

      {tab === 'writer' && <section className="dk-win dk-shop-win" data-slot="2" data-desk="">
        <div className="dk-bar"><span className="dk-bar-title">new_listing.doc</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
        {p.quiet ? <p className="dk-shop-quiet">{p.quiet}</p> : (
          <div className="dk-shop-pad">
            <div className="dk-shop-easel">
              <div className="dk-shop-frame" data-full={p.artUrl ? '' : undefined}>
                {p.artUrl
                  ? <><img src={p.artUrl} alt="The art you set down" draggable={false} /><button type="button" className="dk-shop-frame-x" aria-label="Take the art back" disabled={p.writing} onClick={() => p.onArt(null)}><X size={14} strokeWidth={2.6} aria-hidden /></button></>
                  : <button type="button" className="dk-shop-frame-pick" disabled={p.writing} onClick={() => picker.current?.click()}><ImagePlus size={24} strokeWidth={2.2} aria-hidden /><span>set your art here</span></button>}
              </div>
              <label className="dk-shop-scrap">
                <i>tell me about it</i>
                <textarea value={p.words} maxLength={p.limits.words} rows={4} disabled={p.writing} placeholder="what it is, size, material, how many" onChange={(e) => p.onWords(e.currentTarget.value)} />
              </label>
              <input ref={picker} type="file" accept="image/*" hidden data-testid="shop-picker" onChange={(e) => { const file = e.currentTarget.files?.[0] ?? null; e.currentTarget.value = ''; if (file) p.onArt(file); }} />
            </div>
            <button type="button" className="dk-shop-go" disabled={!canWrite} onClick={p.onWrite}>{p.writing ? 'writing it… up to a minute' : d ? 'write it again ▸' : 'write it for me ▸'}</button>
            <p className="dk-shop-note">A few words is enough. Your companion writes it in your shop voice. You change anything you like.</p>
          </div>
        )}
      </section>}

      {!p.quiet && (
        <section className="dk-win dk-shop-win dk-shop-door" data-slot="3" data-door={door} data-desk="">
          <div className="dk-bar"><span className="dk-bar-title">etsy.key</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
          <div className="dk-shop-pad">
            {door === 'no-keys' && <p className="dk-shop-note">Both halves of your Etsy key go in Settings first, in the list with your other keys. {p.etsy.keystring ? 'The keystring is in. The shared secret is not.' : p.etsy.sharedSecret ? 'The shared secret is in. The keystring is not.' : 'Neither half is in yet.'}</p>}
            {door === 'same-keys' && <p className="dk-shop-note"><b>The same thing is in both slots.</b> The keystring and the shared secret are two different lines on Etsy's Your Apps page. Paste the shared secret into its own slot in Settings, then come back.</p>}
            {door === 'ready' && (
              <>
                <h3 className="dk-shop-lab">1 · tell Etsy where to send you back</h3>
                <p className="dk-shop-note">On etsy.com/developers, open Your Apps, edit your app, and add this as a callback URL. It has to match letter for letter.</p>
                <div className="dk-shop-address">{p.etsy.callback}</div>
                <div className="dk-shop-row"><span className="dk-shop-count">only needed once</span>{stamp('callback', 'copy address')}</div>
                <h3 className="dk-shop-lab">2 · let Virelle in</h3>
                {p.allowUrl
                  ? <a className="dk-shop-go dk-shop-go-link" href={p.allowUrl} target="_blank" rel="noopener noreferrer"><KeyRound size={16} strokeWidth={2.4} aria-hidden />open Etsy and tap allow ▸</a>
                  : <button type="button" className="dk-shop-go" disabled={p.doorBusy} onClick={p.onAllowPage}><KeyRound size={16} strokeWidth={2.4} aria-hidden />{p.doorBusy ? 'asking…' : 'get the door ready ▸'}</button>}
                <p className="dk-shop-note">{p.allowUrl ? 'Etsy asks you once. Tap allow, then come back here. The link is good for ten minutes.' : 'It asks to read your shop and orders and to save drafts. Nothing that deletes, nothing that publishes.'}</p>
              </>
            )}
            {door === 'connected' && (
              <>
                <p className="dk-shop-note"><b>Connected to {p.etsy.shopName ?? 'your shop'}.</b> The house can read your shop and add drafts. It still can't publish anything: that stays yours.</p>
                {p.glance && <p className="dk-shop-glance" role="status">{p.glance}</p>}
                <div className="dk-shop-row"><span className="dk-shop-count">your shop is untouched either way</span><button type="button" className="dk-shop-stamp" disabled={p.doorBusy} onClick={p.onDisconnect}>disconnect</button></div>
              </>
            )}
          </div>
        </section>
      )}

      {p.trouble && (
        <section className="dk-win dk-shop-win dk-shop-pop" data-slot="hl" role="alert" data-desk="">
          <div className="dk-bar"><span className="dk-bar-title">hm</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={p.onClearTrouble}>✕</button></div>
          <p>{p.trouble}</p>
        </section>
      )}

      {d && tab === 'writer' && (
        <section className="dk-win dk-shop-win" data-slot="4" data-desk="">
          <div className="dk-bar"><span className="dk-bar-title">draft</span><span className="dk-dots" aria-hidden><i /><i /><i /></span></div>
          <div className="dk-shop-pad">
            <h3 className="dk-shop-lab">title</h3>
            <div className="dk-shop-pricetag">
              <textarea aria-label="Listing title" value={d.title} maxLength={p.limits.title} rows={3} onChange={(e) => p.onDraft({ ...d, title: e.currentTarget.value.replace(/\n/g, ' ') })} />
            </div>
            <div className="dk-shop-row"><span className="dk-shop-count">{shopCount(d.title.length, p.limits.title)}</span>{stamp('title', 'copy title')}</div>

            <h3 className="dk-shop-lab">{d.tags.length} of {p.limits.tags} tags</h3>
            <div className="dk-shop-tags">
              {d.tags.map((tag) => (
                <button type="button" key={tag} className="dk-shop-tag" aria-label={`Remove tag ${tag}`} onClick={() => p.onDraft({ ...d, tags: d.tags.filter((t) => t !== tag) })}>{tag}<X size={11} strokeWidth={3} aria-hidden /></button>
              ))}
            </div>
            {d.tags.length < p.limits.tags && (
              <div className="dk-shop-addtag">
                <input aria-label="Add a tag" value={newTag} maxLength={p.limits.tag} placeholder={`add a tag, ${p.limits.tag} letters at most`} onChange={(e) => setNewTag(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }} />
                <button type="button" className="dk-shop-stamp" disabled={!shopTag(newTag, p.limits.tag)} onClick={addTag}>add</button>
              </div>
            )}
            <div className="dk-shop-row"><span className="dk-shop-count">tap a tag to pull it off</span>{stamp('tags', 'copy tags')}</div>

            <h3 className="dk-shop-lab">description</h3>
            <div className="dk-shop-tape"><textarea aria-label="Listing description" value={d.description} rows={Math.min(16, Math.max(6, d.description.split('\n').length + 3))} onChange={(e) => p.onDraft({ ...d, description: e.currentTarget.value })} /></div>
            <div className="dk-shop-tape-end" aria-hidden />
            <div className="dk-shop-row"><span className="dk-shop-count">yours to edit</span>{stamp('description', 'copy description')}</div>

            <h3 className="dk-shop-lab">how findable is it</h3>
            <div className="dk-shop-gauge">
              <div className="dk-shop-dial" aria-hidden data-real={real ? '' : undefined}><i style={{ transform: `rotate(${shopNeedle(real ? real.strength : d.strength)}deg)` }} /></div>
              {real
                ? <p className="dk-shop-note"><span className="dk-shop-realmark">from your numbers</span><b>{shopStrengthWord(real.strength)}</b> {real.word}<br />{real.nudge}</p>
                : <p className="dk-shop-note"><b>{shopStrengthWord(d.strength)}</b>{d.nudge ? <><br />{d.nudge}</> : null}</p>}
            </div>

            <h3 className="dk-shop-lab">the real numbers</h3>
            <p className="dk-shop-note">On Etsy's website: Shop Manager, then Stats, then Marketplace Insights. Look a tag up there and type in what it says. I keep every number you give me.</p>
            {p.numbersNote ? <p className="dk-shop-note" role="status">{p.numbersNote}</p> : (
              <div className="dk-shop-ledger">
                <div className="dk-shop-ledger-head" aria-hidden><span>tag</span><span>searches</span><span>listings</span></div>
                {d.tags.map((tag) => {
                  const n = numbers[tag];
                  return (
                    <div key={tag} className="dk-shop-ledger-row" data-heat={n ? tagHeat(n.searches) : undefined}>
                      <span className="dk-shop-ledger-tag">{tag}{n ? <small>{tagHeatWord(n)}</small> : null}</span>
                      <input key={`s:${n?.searches ?? ''}`} aria-label={`Searches for ${tag}`} inputMode="decimal" maxLength={11} placeholder="·" defaultValue={n ? n.searches.toLocaleString('en-US') : ''} onBlur={(e) => rowDone(e, tag)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                      <input key={`l:${n?.listings ?? ''}`} aria-label={`Listings for ${tag}`} inputMode="decimal" maxLength={11} placeholder="·" defaultValue={n && n.listings !== null ? n.listings.toLocaleString('en-US') : ''} onBlur={(e) => rowDone(e, tag)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
                    </div>
                  );
                })}
              </div>
            )}
            <div className="dk-shop-row"><span className="dk-shop-count">{lookedUp} of {d.tags.length} looked up{real ? '' : ` · the dial moves at ${NUMBERS_DIAL_AT}`}</span><span className="dk-shop-count">listings is optional</span></div>
            {door === 'connected' && (
              <div className="dk-shop-save">
                <h3 className="dk-shop-lab">put it in your shop, as a draft</h3>
                {p.shelf && p.shelf.length > 0 ? (
                  <>
                    <label className="dk-shop-like">
                      <i>list it like</i>
                      <select aria-label="List it like one of your listings" value={p.likeId ?? ''} disabled={p.saving || !!p.saved} onChange={(e) => p.onLike(e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
                        <option value="">pick one of your listings…</option>
                        {p.shelf.map((l) => <option key={l.listingId} value={l.listingId}>{shelfLine(l)}</option>)}
                      </select>
                    </label>
                    <p className="dk-shop-note">{like ? <>Copies its category, who made it{like.kind === 'download' ? '' : ', shipping'} and returns. {shelfKindWord(like.kind)}</> : 'Pick the listing this one is most like. I copy its category, who made it, shipping and returns, so I guess at none of them.'}</p>
                    <div className="dk-shop-till">
                      <label className="dk-shop-coin" data-bad={p.price.trim() && !priceOk ? '' : undefined}><i>price{like?.currency ? ` · ${like.currency}` : ''}</i><input aria-label="Price" inputMode="decimal" value={p.price} maxLength={9} placeholder="4.50" disabled={p.saving || !!p.saved} onChange={(e) => p.onPrice(e.currentTarget.value)} /></label>
                      <label className="dk-shop-coin" data-bad={p.quantity.trim() && !quantityOk ? '' : undefined}><i>how many</i><input aria-label="How many you have" inputMode="numeric" value={p.quantity} maxLength={3} placeholder="1" disabled={p.saving || !!p.saved} onChange={(e) => p.onQuantity(e.currentTarget.value)} /></label>
                    </div>
                    {p.hasArt && !p.saved && (
                      <label className="dk-shop-tick"><input type="checkbox" checked={p.withPicture} disabled={p.saving} onChange={(e) => p.onWithPicture(e.currentTarget.checked)} /><span>put my picture on it as the first photo{like && like.kind !== 'physical' ? '. For a download, that shows the art itself: untick it if the picture is the thing you sell.' : ''}</span></label>
                    )}
                    {p.saved ? (
                      <div className="dk-shop-saved" role="status">
                        <span className="dk-shop-bigstamp" data-done=""><Check size={18} strokeWidth={2.8} aria-hidden />saved as a draft</span>
                        <p className="dk-shop-note" data-picture={p.picture}>{draftPictureLine(p.picture, p.saved.kind, p.pictureWhy)}</p>
                        <a className="dk-shop-go dk-shop-go-link" href={p.saved.editUrl} target="_blank" rel="noopener noreferrer">open the draft on Etsy ▸</a>
                        <p className="dk-shop-count">Change anything above and the stamp comes back, for a second draft.</p>
                      </div>
                    ) : (
                      <div className="dk-shop-row"><span className="dk-shop-count">{p.saving ? 'handing it to Etsy…' : missing ?? 'a draft only. not public.'}</span>
                        <button type="button" className="dk-shop-bigstamp" disabled={!canSave} onClick={p.onSave}><Stamp size={18} strokeWidth={2.4} aria-hidden />{p.saving ? 'saving…' : 'save as draft'}</button>
                      </div>
                    )}
                  </>
                ) : <p className="dk-shop-note">{p.shelfNote ?? 'asking Etsy for your listings…'}</p>}
              </div>
            )}
            <p className="dk-shop-foot">{real ? "The dial is running on the numbers you typed in. Where its lines fall is still the house's rule of thumb. " : "The dial is your companion's judgment from the title and tags, not Etsy's numbers. "}{door === 'connected' ? 'Only the save stamp touches your shop, and all it can do is add a draft. Publishing stays yours.' : 'Nothing here touches your shop: copy what you like and paste it into Etsy.'}</p>
          </div>
        </section>
      )}
    </>
  );
}
