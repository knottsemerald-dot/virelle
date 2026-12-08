/**
 * Quest fireworks: the payoff for finishing a quest.
 *
 * A spark leaves the button that was pressed, then three shells open over the
 * screen in the quest's own colour with white and gold, and a small banner
 * counts the XP up. It draws on its own canvas above everything, never blocks
 * a tap, and removes itself when the last spark is out.
 *
 * With "reduce motion" switched on in the phone's settings there are no
 * particles: only the banner.
 */
import { FIREWORK_BURSTS, playQuestFireworks } from './house-sounds';
import { haptic } from './utils';

export interface QuestFireworkOptions {
  /** Where the press happened, in viewport pixels. Defaults to low centre. */
  x?: number;
  y?: number;
  /** The quest category's colour. */
  color: string;
  xp: number;
  /** Banner line under the XP, e.g. "Dominion". */
  label?: string;
  /** Set when the quest pushed its category up a level. */
  levelUp?: number;
}

type Spark = { x: number; y: number; vx: number; vy: number; born: number; life: number; size: number; color: string; twinkle: number };
type Shell = { at: number; x: number; y: number; fromX: number; fromY: number; open: boolean; color: string };

const GOLD = '#f6d98b';
const WHITE = '#ffffff';
const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

function banner(o: QuestFireworkOptions): void {
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.style.cssText = `position:fixed;left:50%;top:22%;z-index:2147483001;transform:translate(-50%,10px) scale(.92);opacity:0;pointer-events:none;
    padding:12px 22px;border-radius:20px;text-align:center;font-weight:700;color:#fff;white-space:nowrap;
    background:color-mix(in srgb, ${o.color} 30%, rgba(18,12,22,.86));border:1px solid ${o.color};
    box-shadow:0 0 34px color-mix(in srgb, ${o.color} 55%, transparent);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);
    transition:opacity .28s ease, transform .42s cubic-bezier(.2,1.5,.4,1)`;
  const xp = document.createElement('div');
  xp.style.cssText = `font-size:28px;line-height:1.1;color:${GOLD};text-shadow:0 0 14px ${o.color}`;
  xp.textContent = '+0 XP';
  const sub = document.createElement('div');
  sub.style.cssText = 'font-size:11px;letter-spacing:.2em;text-transform:uppercase;opacity:.9;margin-top:3px';
  sub.textContent = o.levelUp ? `${o.label ?? 'Quest'} · Level ${o.levelUp}!` : `${o.label ?? 'Quest'} complete`;
  el.append(xp, sub);
  document.body.append(el);
  requestAnimationFrame(() => { el.style.opacity = '1'; el.style.transform = 'translate(-50%,0) scale(1)'; });
  const began = performance.now();
  const count = (now: number) => {
    const t = Math.min(1, (now - began - 250) / 700);
    xp.textContent = `+${Math.round(o.xp * Math.max(0, 1 - (1 - t) ** 3))} XP`;
    if (t < 1 && el.isConnected) requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  window.setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translate(-50%,-14px) scale(.96)'; }, 2300);
  window.setTimeout(() => el.remove(), 2800);
}

export function launchQuestFireworks(o: QuestFireworkOptions): void {
  if (typeof document === 'undefined') return;
  banner(o);
  haptic(18);
  // sparkle.cfg: with fireworks switched off the XP banner still shows; nothing bursts or bangs.
  if (document.documentElement.dataset.dkFireworks === 'off') return;
  playQuestFireworks();
  if (reduced()) return;

  const canvas = document.createElement('canvas');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = window.innerWidth, height = window.innerHeight;
  canvas.width = width * ratio; canvas.height = height * ratio;
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483000;pointer-events:none';
  canvas.setAttribute('aria-hidden', 'true');
  const g = canvas.getContext('2d');
  if (!g) return;
  g.scale(ratio, ratio);
  document.body.append(canvas);

  const fromX = o.x ?? width / 2, fromY = o.y ?? height * 0.8;
  const palette = [o.color, WHITE, GOLD];
  const shells: Shell[] = FIREWORK_BURSTS.map((at, i) => ({
    at: at * 1000,
    x: width * [0.5, 0.26, 0.74][i] + (Math.random() - 0.5) * width * 0.08,
    y: height * [0.3, 0.4, 0.36][i] + (Math.random() - 0.5) * height * 0.05,
    fromX, fromY, open: false, color: palette[i],
  }));
  const sparks: Spark[] = [];
  const burst = (shell: Shell, now: number) => {
    const count = 54;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.2;
      const speed = (i % 3 === 0 ? 0.55 : 1) * (2.6 + Math.random() * 2.2);
      sparks.push({
        x: shell.x, y: shell.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, born: now,
        life: 900 + Math.random() * 600, size: 1.4 + Math.random() * 1.8,
        color: i % 5 === 0 ? WHITE : i % 4 === 0 ? GOLD : shell.color, twinkle: Math.random() * Math.PI * 2,
      });
    }
    haptic(12);
  };
  // The press itself throws a small fountain from the button.
  for (let i = 0; i < 18; i += 1) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
    const speed = 1.5 + Math.random() * 3;
    sparks.push({ x: fromX, y: fromY, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, born: 0, life: 520 + Math.random() * 300, size: 1 + Math.random() * 1.4, color: i % 2 ? o.color : GOLD, twinkle: Math.random() * 6 });
  }

  const began = performance.now();
  let last = began;
  const frame = (stamp: number) => {
    const now = stamp - began;
    const step = Math.min(2.5, (stamp - last) / 16.67);
    last = stamp;
    g.clearRect(0, 0, width, height);
    g.globalCompositeOperation = 'lighter';

    for (const shell of shells) {
      if (shell.open) continue;
      const rise = 330;
      const t = (now - (shell.at - rise)) / rise;
      if (t >= 1) { shell.open = true; burst(shell, now); continue; }
      if (t <= 0) continue;
      const ease = 1 - (1 - t) ** 2;
      const x = shell.fromX + (shell.x - shell.fromX) * ease, y = shell.fromY + (shell.y - shell.fromY) * ease;
      g.globalAlpha = 0.9;
      g.fillStyle = GOLD;
      g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 0.35;
      g.beginPath(); g.arc(x - (shell.x - shell.fromX) * 0.03, y - (shell.y - shell.fromY) * 0.03, 1.6, 0, Math.PI * 2); g.fill();
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      const age = (now - s.born) / s.life;
      if (age >= 1) { sparks.splice(i, 1); continue; }
      if (age < 0) continue;
      s.vx *= 0.975 ** step; s.vy = s.vy * 0.975 ** step + 0.045 * step;
      s.x += s.vx * step; s.y += s.vy * step;
      const glitter = age > 0.55 ? 0.55 + 0.45 * Math.sin(now / 38 + s.twinkle) : 1;
      g.globalAlpha = Math.max(0, (1 - age) ** 1.4) * glitter;
      g.fillStyle = s.color;
      g.beginPath(); g.arc(s.x, s.y, s.size * (1 - age * 0.4), 0, Math.PI * 2); g.fill();
      g.globalAlpha *= 0.28;
      g.beginPath(); g.arc(s.x, s.y, s.size * 3.2, 0, Math.PI * 2); g.fill();
    }

    g.globalAlpha = 1;
    if (sparks.length || shells.some((shell) => !shell.open)) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
  // Belt and braces: a backgrounded tab pauses animation frames, so never leave the canvas behind.
  window.setTimeout(() => canvas.remove(), 6000);
}
