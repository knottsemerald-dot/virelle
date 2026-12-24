// The Allowance room in the Desktop look, built to her approved drawing (2026-12-07):
// a little bank. Four folder tabs behind allowance.exe, whose only control is the
// all-spending switch. Every action here is handed in from AllowanceApp unchanged;
// this file draws, it does not decide. Styles: `.dk-al-*` at the end of DesktopSkin.css.
import React, { useState } from 'react';
import { motion } from 'motion/react';
import { DeskShellContext, DeskTaskbar } from './DeskChrome';
import { DeskWin, DeskKV } from './DeskBits';
import { DeskSwitch } from './DesktopLookCard';
import { Pass } from './IntegrationsDeskBits';

type Account = { companionSlug: string; balanceCents: number; refillCents: number; refillCadence: 'none' | 'weekly' | 'monthly'; nextRefillAt: string | null; singlePurchaseLimitCents: number; frozen: boolean };
type Ledger = { id: string; companion_id: string; kind: string; amount_cents: number; title: string; merchant: string | null; item_url: string | null; status: string; gift_hidden: number; concealed?: boolean; managed?: boolean; revealed_at?: string | null; created_at: string };
type Job = { reservation_id: string; companion_id: string; phase: string; payment_accepted: number; merchant_confirmed: number; message: string; updated_at: string };
type Idea = { id: string; companion_id: string; title: string; target_cents: number; progressCents: number; gift_hidden: number; status: string };
type State = { globalFrozen: boolean; accounts: Account[]; ledger: Ledger[]; jobs?: Job[]; ideas?: Idea[] };
type Profile = { email: string; firstName: string; lastName: string; address1: string; address2: string; city: string; region: string; postalCode: string; country: string; phone: string };

export interface AllowanceDeskProps {
  onClose: () => void;
  state: State | null;
  error: string;
  call: (path: string, method: string, body: unknown) => Promise<void>;
  ensure: (slug: string) => Promise<void>;
  fund: Record<string, string>;
  setFund: (next: Record<string, string>) => void;
  privacyKey: string;
  setPrivacyKey: (v: string) => void;
  privacyConfigured: boolean;
  privacyMessage: string;
  connectPrivacy: () => Promise<void>;
  shopQuery: string;
  setShopQuery: (v: string) => void;
  shopper: string;
  setShopper: (v: string) => void;
  products: any[];
  shopping: boolean;
  searchShopify: () => Promise<void>;
  profileConfigured: boolean;
  profile: Profile;
  setProfile: (p: Profile) => void;
  saveProfile: () => Promise<void>;
  /** Which tab to open on. Wallets unless told otherwise (the checks use this to draw the other three). */
  startTab?: 'wallets' | 'receipts' | 'shops' | 'setup';
}

type Tab = 'wallets' | 'receipts' | 'shops' | 'setup';
const TABS: Tab[] = ['wallets', 'receipts', 'shops', 'setup'];
const SLUGS = ['companion-a', 'companion-b'] as const;
const NAMES: Record<string, string> = { 'companion-a': 'Companion A', 'companion-b': 'Companion B', 'companion-a-b': 'Companion A & Companion B' };
const money = (c: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(c / 100);
const isConcealed = (x: Ledger) => x.concealed ?? Boolean(x.gift_hidden && !x.revealed_at);

// A purchase's six steps, in order, and the words for every phase the house can report.
const TRACK = ['queued', 'checking', 'preparing', 'paying', 'reconciling', 'confirmed'];
const TRACK_WORDS = ['queued', 'price', 'card', 'paying', 'receipt', 'done'];
const PHASE: Record<string, string> = { queued: 'queued', checking: 'checking the price', preparing: 'preparing the payment', paying: 'paying once', reconciling: 'checking the receipt', confirmed: 'confirmed', review: 'needs review', failed: 'stopped before payment' };
const PROFILE_FIELDS: ReadonlyArray<[keyof Profile, string, boolean]> = [
  ['email', 'email', true], ['firstName', 'first name', false], ['lastName', 'last name', false], ['address1', 'street address', true], ['address2', 'unit (optional)', false],
  ['city', 'city', false], ['region', 'state', false], ['postalCode', 'ZIP', false], ['country', 'country code', false], ['phone', 'phone (optional)', false],
];

/** "Dec 27" from a stored date, or nothing if it isn't one. */
export function refillDay(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** How many of the six blocks a phase lights, and whether the last lit one is "now". */
export function trackLit(phase: string): { lit: number; now: boolean } {
  const i = TRACK.indexOf(phase);
  if (phase === 'confirmed') return { lit: 6, now: false };
  return i < 0 ? { lit: 0, now: false } : { lit: i + 1, now: true };
}

function Face({ slug, small }: { slug: string; small?: boolean }) {
  return <span className="dk-tree-face dk-pf-face dk-al-face" data-b={slug === 'companion-b' || undefined} data-small={small || undefined} aria-hidden>{(NAMES[slug] || slug).charAt(0).toUpperCase()}</span>;
}

/** A crooked question with its own file name and its own two answers. */
export function Ask({ file, text, no, yes, onNo, onYes }: { file: string; text: string; no: string; yes: string; onNo: () => void; onYes: () => void }) {
  return (
    <div className="dk-gover dk-mover dk-lb-over dk-pk-ask" data-desk="" onClick={onNo}>
      <section className="dk-win dk-bwin dk-lb-sheet" role="dialog" aria-modal="true" aria-label={text} onClick={(e) => e.stopPropagation()} style={{ ['--dk-bar' as string]: 'var(--dk-highlight)', ['--dk-on-bar' as string]: 'var(--dk-on-highlight,var(--dk-ink))' }}>
        <div className="dk-bar"><span className="dk-bar-title">{file}</span><button type="button" className="dk-apps-back" aria-label="Close" onClick={onNo}>✕</button></div>
        <p className="dk-bline">{text}</p>
        <div className="dk-ltools dk-ltools-top">
          <button type="button" className="dk-jbtn" onClick={onNo}>{no}</button>
          <button type="button" className="dk-lbig" onClick={onYes}>{yes}</button>
        </div>
      </section>
    </div>
  );
}

function Purchase({ job, checkPayment }: { job: Job; checkPayment: (id: string) => void }) {
  const [open, setOpen] = useState(job.phase === 'review');
  const t = trackLit(job.phase);
  const review = job.phase === 'review';
  return (
    <div className="dk-al-job">
      <div className="dk-sk-file dk-ig-row"><Face slug={job.companion_id} small /><span className="dk-sk-name"><b role="status">{NAMES[job.companion_id] || job.companion_id} · {PHASE[job.phase] || job.phase}</b>{job.phase === 'failed' && <small>nothing was charged</small>}</span></div>
      {review ? (
        <>
          <p className="dk-al-warn"><b>Do not retry.</b>{job.message}</p>
          <div className="dk-lrow"><button type="button" className="dk-lbig" onClick={() => checkPayment(job.reservation_id)}>CHECK THE PAYMENT · no new charge</button></div>
        </>
      ) : (
        <>
          <div className="dk-al-track" role="img" aria-label={`Step ${t.lit} of 6`}>{TRACK.map((p, i) => <i key={p} data-lit={i < t.lit || undefined} data-now={(t.now && i === t.lit - 1) || undefined} />)}</div>
          <div className="dk-al-trackn" aria-hidden>{TRACK_WORDS.map((w) => <span key={w}>{w}</span>)}</div>
        </>
      )}
      {open && (
        <div className="dk-al-inner">
          {!review && job.message && <p className="dk-ig-note">{job.message}</p>}
          <DeskKV k="payment accepted">{job.payment_accepted ? 'yes' : 'not verified'}</DeskKV>
          <DeskKV k="shop confirmed">{job.merchant_confirmed ? 'yes' : 'not verified'}</DeskKV>
          <DeskKV k="updated">{new Date(job.updated_at).toLocaleString()}</DeskKV>
        </div>
      )}
      <div className="dk-wk-foot"><button type="button" className="dk-wk-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'details ▴' : 'details ▾'}</button></div>
    </div>
  );
}

export function AllowanceDesk(p: AllowanceDeskProps) {
  const deskShell = React.useContext(DeskShellContext);
  const [tab, setTab] = useState<Tab>(p.startTab ?? 'wallets');
  const [managing, setManaging] = useState<string | null>(null);
  const [aboutSavings, setAboutSavings] = useState(false);
  const [pastOpen, setPastOpen] = useState(false);
  const [asking, setAsking] = useState<{ kind: 'reveal' | 'refund'; id: string } | null>(null);
  const { state, call } = p;
  const frozen = !!state?.globalFrozen;
  const jobs = state?.jobs ?? [];
  const ideas = state?.ideas ?? [];
  const active = jobs.filter((j) => !['confirmed', 'failed'].includes(j.phase));
  const past = jobs.filter((j) => ['confirmed', 'failed'].includes(j.phase));
  const checkPayment = (id: string) => { void call(`/api/allowance/purchases/${id}/check-payment`, 'POST', {}); };
  const waiting = active.filter((j) => j.phase === 'review').length;

  const wallets = !state ? <DeskWin title="vault/" slot={3}><p className="dk-bline dk-ig-wait">Opening the vault…</p></DeskWin> : (
    <>
      {SLUGS.map((slug, i) => {
        const a = state.accounts.find((x) => x.companionSlug === slug);
        const name = NAMES[slug];
        const open = managing === slug;
        const day = refillDay(a?.nextRefillAt ?? null);
        return (
          <DeskWin key={slug} title={`${name.toLowerCase()}.wallet`} slot={i === 0 ? 1 : 4} right={a ? undefined : 'not set up'}>
            <div className="dk-al-wal">
              <Face slug={slug} />
              <span className="dk-al-till" role="img" aria-label={`${name} has ${money(a?.balanceCents || 0)}`}>{money(a?.balanceCents || 0).split('').map((c, n) => <b key={n} data-d={/\d/.test(c) ? undefined : ''}>{c}</b>)}</span>
            </div>
            {!a ? (
              <>
                <div className="dk-lrow dk-ig-bigrow"><button type="button" className="dk-lbig" onClick={() => p.ensure(slug)}>CREATE THE WALLET, FROZEN ▸</button></div>
                <p className="dk-ig-note">It starts paused and empty. Nothing can be spent until you fund it and switch it on.</p>
              </>
            ) : (
              <>
                <div className="dk-al-walsub">
                  <span>{a.refillCadence === 'none' ? 'no refill' : `${money(a.refillCents)} ${a.refillCadence}`} · {a.singlePurchaseLimitCents > 0 ? `${money(a.singlePurchaseLimitCents)} max each` : 'no cap'}</span>
                  {a.frozen ? <span className="dk-al-paused">PAUSED</span> : day && a.refillCadence !== 'none' ? <span>refills {day}</span> : null}
                </div>
                {open && (
                  <div className="dk-al-inner">
                    <div className="dk-lrow">
                      <span className="dk-ig-lab">add funds</span>
                      <input className="dk-lfield" inputMode="decimal" aria-label="Add allowance amount" placeholder="amount" value={p.fund[slug] || ''} onChange={(e) => p.setFund({ ...p.fund, [slug]: e.target.value })} />
                      <button type="button" className="dk-lbig" aria-label="Add funds" onClick={() => { const cents = Math.round(Number(p.fund[slug]) * 100); if (cents > 0) void call(`/api/allowance/accounts/${slug}/fund`, 'POST', { cents, note: 'Allowance funding' }).then(() => p.setFund({ ...p.fund, [slug]: '' })); }}>ADD ▸</button>
                    </div>
                    <div className="dk-lrow">
                      <span className="dk-ig-grow">This wallet can spend<small>Off pauses {name} only.</small></span>
                      <DeskSwitch on={!a.frozen} label={a.frozen ? 'Unfreeze this account' : 'Freeze this account'} onChange={() => { void call(`/api/allowance/accounts/${slug}`, 'PUT', { refillCents: a.refillCents, refillCadence: a.refillCadence, nextRefillAt: a.nextRefillAt, singlePurchaseLimitCents: a.singlePurchaseLimitCents, frozen: !a.frozen }); }} />
                    </div>
                  </div>
                )}
                <div className="dk-wk-foot"><button type="button" className="dk-wk-more" aria-expanded={open} onClick={() => setManaging(open ? null : slug)}>{open ? 'close ▴' : 'manage ▾'}</button></div>
              </>
            )}
          </DeskWin>
        );
      })}

      <DeskWin title="savings/" slot={3} right={ideas.length ? `${ideas.length} ${ideas.length === 1 ? 'goal' : 'goals'}` : 'no goals yet'}>
        {ideas.length === 0 ? <p className="dk-bline">No goals yet.</p> : (
          <div className="dk-al-jars">
            {ideas.map((i) => (
              <div key={i.id} className="dk-al-jar">
                {i.gift_hidden ? <i className="dk-al-box" aria-hidden /> : <div className="dk-al-glass" aria-hidden><i style={{ height: `${i.target_cents > 0 ? Math.round((i.progressCents / i.target_cents) * 100) : 0}%` }} /></div>}
                <b>{NAMES[i.companion_id] || i.companion_id}</b>
                {i.gift_hidden ? 'a concealed idea' : i.title}
                <small>{money(i.progressCents)} of {money(i.target_cents)}</small>
              </div>
            ))}
          </div>
        )}
        <div className="dk-wk-foot"><button type="button" className="dk-wk-more dk-ig-left" aria-expanded={aboutSavings} onClick={() => setAboutSavings(!aboutSavings)}>{aboutSavings ? 'about savings ▴' : 'about savings ▾'}</button></div>
        {aboutSavings && <p className="dk-ig-note">A goal tracks what's in the wallet. It doesn't set money aside or make a separate pot.</p>}
      </DeskWin>

      {active.length > 0 && (
        <DeskWin title="buying_now/" slot={2} right={waiting ? `${waiting} ${waiting === 1 ? 'needs' : 'need'} you` : `${active.length} on ${active.length === 1 ? 'its' : 'their'} way`}>
          {active.map((j) => <Purchase key={j.reservation_id} job={j} checkPayment={checkPayment} />)}
        </DeskWin>
      )}
    </>
  );

  const receipts = !state ? null : (
    <>
      <DeskWin title="receipts.tape" slot={5} className="dk-al-tapewin" right={state.ledger.length ? `${state.ledger.length} ${state.ledger.length === 1 ? 'line' : 'lines'}` : 'empty'}>
        <div className="dk-al-tape">
          <div className="dk-al-tapehead">HOUSE OF VIRELLE<br />possession shelf</div>
          {state.ledger.length === 0 && <div className="dk-al-ln dk-al-none">Nothing bought, saved or reserved yet.</div>}
          {state.ledger.map((x) => {
            const hidden = isConcealed(x);
            const ready = !x.managed && x.kind === 'reserve' && x.status === 'ready';
            const bought = x.kind === 'reserve' && x.status === 'purchased';
            return (
              <div key={x.id} className="dk-al-ln">
                <div className="dk-al-a"><span>{hidden && <i className="dk-al-box" data-small="" aria-hidden />}{hidden ? 'Concealed gift' : x.title}</span><span>{x.amount_cents >= 0 ? '+' : ''}{money(x.amount_cents)}</span></div>
                <div className="dk-al-s">{NAMES[x.companion_id] || x.companion_id} · {x.kind} · {x.status}</div>
                {(ready || bought) && (
                  <div className="dk-al-acts">
                    {ready && !hidden && x.item_url && <a className="dk-lbig" href={x.item_url} target="_blank" rel="noopener noreferrer">checkout ▸</a>}
                    {ready && <button type="button" className="dk-jbtn" onClick={() => call(`/api/allowance/purchases/${x.id}/complete`, 'POST', { note: 'Checkout confirmed by owner' })}>mark purchased</button>}
                    {ready && <button type="button" className="dk-jbtn" aria-label="Cancel reservation" onClick={() => call(`/api/allowance/purchases/${x.id}/cancel`, 'POST', {})}>✕</button>}
                    {bought && hidden && <button type="button" className="dk-lbig" onClick={() => setAsking({ kind: 'reveal', id: x.id })}>REVEAL GIFT</button>}
                    {bought && <button type="button" className="dk-jbtn" onClick={() => setAsking({ kind: 'refund', id: x.id })}>record refund</button>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="dk-al-tear" aria-hidden />
      </DeskWin>
      {past.length > 0 && (
        <DeskWin title="past_purchases/" slot={2} right={<button type="button" className="dk-wk-more" aria-expanded={pastOpen} onClick={() => setPastOpen(!pastOpen)}>{pastOpen ? 'fold ▴' : `open ▾ ${past.length}`}</button>}>
          {pastOpen ? past.map((j) => <Purchase key={j.reservation_id} job={j} checkPayment={checkPayment} />) : <p className="dk-bline">Purchases that finished or stopped.</p>}
        </DeskWin>
      )}
    </>
  );

  const shops = (
    <DeskWin title="shop_window/" slot={1}>
      <div className="dk-al-awning" aria-hidden />
      <p className="dk-bline">Browse only. We choose our own purchases.</p>
      <div className="dk-lrow">
        <span className="dk-ig-lab">whose budget</span>
        {SLUGS.map((slug) => <button key={slug} type="button" className="dk-lchip" aria-pressed={p.shopper === slug} data-on={p.shopper === slug || undefined} onClick={() => p.setShopper(slug)}>{NAMES[slug]} · {money(state?.accounts.find((x) => x.companionSlug === slug)?.balanceCents || 0)}</button>)}
      </div>
      <div className="dk-lrow">
        <input className="dk-lfield" value={p.shopQuery} placeholder="peek through the shop window…" aria-label="What to look for" onChange={(e) => p.setShopQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void p.searchShopify(); }} />
        <button type="button" className="dk-lbig" aria-label="Search Shopify" disabled={p.shopping || !p.shopQuery.trim()} onClick={() => void p.searchShopify()}>{p.shopping ? 'LOOKING…' : 'LOOK ▸'}</button>
      </div>
      {p.products.length > 0 && (
        <div className="dk-al-shelf">
          {p.products.map((prod) => {
            const available = prod.variants?.find((x: any) => x.availability?.available);
            const v = available !== undefined ? available : prod.variants?.[0];
            if (!v) return null;
            return (
              <div key={prod.id} className="dk-al-item">
                {prod.media?.[0]?.url ? <img src={prod.media[0].url} alt="" /> : <div className="dk-al-ph" aria-hidden />}
                <div><b>{prod.title}</b><small>{v.seller?.name} · {money(Number(v.price?.amount) || 0)}</small>{v.url && <a className="dk-jbtn" href={v.url} target="_blank" rel="noopener noreferrer">view ▸</a>}</div>
              </div>
            );
          })}
        </div>
      )}
    </DeskWin>
  );

  const setup = (
    <>
      <DeskWin title="privacy.key" slot={3} right="the card maker">
        <Pass lamp={p.privacyConfigured ? 'on' : 'off'} title="Privacy" sub={p.privacyConfigured ? 'Key connected. One-time purchases.' : 'No key yet. Connect your Privacy API key.'}>
          <a className="dk-jbtn" href="https://app.privacy.com/" target="_blank" rel="noopener noreferrer">open Privacy ▸</a>
        </Pass>
        <div className="dk-lrow">
          <input className="dk-lfield" type="password" autoComplete="off" value={p.privacyKey} aria-label="Privacy API key" placeholder={p.privacyConfigured ? 'replace the key' : 'Privacy API key'} onChange={(e) => p.setPrivacyKey(e.target.value)} />
          <button type="button" className="dk-lbig" disabled={!p.privacyKey.trim()} onClick={() => void p.connectPrivacy()}>SAVE &amp; TEST</button>
        </div>
        {p.privacyMessage && <p className="dk-ig-note" role="status">{p.privacyMessage}</p>}
        <p className="dk-ig-note">Secure handoff stays available if you'd rather check out by hand.</p>
      </DeskWin>
      <DeskWin title="delivery.label" slot={5} right="where parcels go">
        <p className="dk-bline">{p.profileConfigured ? 'An address is on file, encrypted. Filling this in again replaces it.' : 'Add a delivery address for checkout. It is kept encrypted.'}</p>
        <div className="dk-al-label">
          <div className="dk-al-to"><span>DELIVER TO</span><span>HOUSE OF VIRELLE</span></div>
          <div className="dk-al-g">
            {PROFILE_FIELDS.map(([key, label, wide]) => <input key={key} className="dk-lfield" data-wide={wide || undefined} type={key === 'email' ? 'email' : 'text'} autoComplete="off" value={p.profile[key]} placeholder={label} aria-label={label} onChange={(e) => p.setProfile({ ...p.profile, [key]: e.target.value })} />)}
          </div>
          <div className="dk-al-barcode" aria-hidden />
        </div>
        <div className="dk-ltools"><span /><button type="button" className="dk-lbig" onClick={() => void p.saveProfile()}>ENCRYPT &amp; SAVE ▸</button></div>
      </DeskWin>
    </>
  );

  return (
    <motion.div
      className="dk dk-quests dk-ig dk-al absolute inset-0 z-40 flex flex-col"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.2 } }}
    >
      <div className="dk-grid-paper" aria-hidden />
      <div className="dk-apps-scroll bytelight-app-body" data-desk="">
        <div className="dk-qtabs dk-xr-tabs" role="tablist" aria-label="Allowance section">
          {TABS.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className="dk-thread-tab" data-on={tab === t} onClick={() => setTab(t)}>{t}</button>)}
        </div>
        <section className="dk-win dk-apps-top">
          <div className="dk-bar">
            <button type="button" className="dk-apps-back" aria-label="Back from Allowance" onClick={p.onClose}>◂</button>
            <span className="dk-bar-title">allowance.exe</span>
            <span className="dk-dots" aria-hidden><i /><i /><i /></span>
          </div>
          <div className="dk-al-vault">
            <span className="dk-ig-grow">All spending<small>One switch for both wallets.</small></span>
            <button type="button" role="switch" aria-checked={frozen} aria-label="Freeze all spending" className="dk-al-big" data-frozen={frozen || undefined} disabled={!state} onClick={() => call('/api/allowance/freeze', 'PATCH', { frozen: !state?.globalFrozen })}><b>LIVE</b><b>FROZEN</b></button>
          </div>
          {frozen && <div className="dk-al-ice" role="status">Everything is frozen. Nobody can spend until you set it live.</div>}
        </section>
        {p.error && <DeskWin title="uh_oh.txt" tilt={0} className="dk-bpop"><p className="dk-ig-note" data-bad="" role="alert">{p.error}</p></DeskWin>}
        {tab === 'wallets' && wallets}
        {tab === 'receipts' && (receipts ?? <DeskWin title="vault/" slot={3}><p className="dk-bline dk-ig-wait">Opening the vault…</p></DeskWin>)}
        {tab === 'shops' && shops}
        {tab === 'setup' && setup}
      </div>
      {deskShell && <DeskTaskbar apps={deskShell.dockApps.slice(0, 4)} active={deskShell.active} onOpenApp={deskShell.onOpenApp} onStart={deskShell.onStart} onHome={deskShell.onHome} badge={deskShell.badge} />}
      {asking?.kind === 'reveal' && <Ask file="reveal.txt" text="Reveal this surprise gift now? Once it's open it can't be wrapped again." no="keep it wrapped" yes="REVEAL" onNo={() => setAsking(null)} onYes={() => { const id = asking.id; setAsking(null); void call(`/api/allowance/purchases/${id}/reveal`, 'POST', {}); }} />}
      {asking?.kind === 'refund' && <Ask file="refund.txt" text="Only record this after the merchant has actually refunded the payment. Has the refund been received?" no="not yet" yes="YES, RECORD IT" onNo={() => setAsking(null)} onYes={() => { const id = asking.id; setAsking(null); void call(`/api/allowance/purchases/${id}/refund`, 'POST', { note: 'Refund confirmed by owner' }); }} />}
    </motion.div>
  );
}
