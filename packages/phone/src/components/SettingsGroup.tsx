// A collapsible group on the Settings > Appearance tab (Slice 2b). The operator:
// "a little collapsible button for the groups so I can choose one and open it
// up, because it IS a lot of data." The header is a full-width glass bar;
// open/closed is remembered per group on this device.
import React, { useContext, useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../lib/utils";

const KEY = "bytelight-settings-groups";

/** Desktop look (her design, 2026-12-06): Settings is a control panel. Its groups
 *  are icons, and only the one she tapped is open, as its own window. */
export interface DeskSettings {
  open: string | null;
  setOpen: (id: string | null) => void;
  /** The window's file name and title-bar color slot, by group id. */
  files: Record<string, { file: string; slot: number }>;
}
export const DeskSettingsContext = React.createContext<DeskSettings | null>(null);

function readOpen(id: string, fallback: boolean): boolean {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    return typeof saved[id] === "boolean" ? saved[id] : fallback;
  } catch {
    return fallback;
  }
}

function writeOpen(id: string, open: boolean) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    localStorage.setItem(KEY, JSON.stringify({ ...saved, [id]: open }));
  } catch {
    /* storage blocked: the group still opens and closes, it just won't remember */
  }
}

interface Props {
  id: string;
  title: string;
  summary: string;
  defaultOpen?: boolean;
  customized?: boolean;
  /** Not shown at all, e.g. glass settings while the Desktop look is on. */
  hidden?: boolean;
  colors: { panelBorder: string; textMain: string; textMuted: string; accentText: string };
  children: React.ReactNode;
}

export function SettingsGroup({ id, title, summary, defaultOpen = false, customized = false, hidden = false, colors, children }: Props) {
  const [open, setOpen] = useState(() => readOpen(id, defaultOpen));
  const desk = useContext(DeskSettingsContext);
  const deskOpen = desk?.setOpen;
  useEffect(() => {
    const reveal = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) return;
      deskOpen?.(id);
      setOpen(true);
      writeOpen(id, true);
      requestAnimationFrame(() => document.getElementById(`settings-group-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    };
    window.addEventListener("bytelight-open-settings-group", reveal);
    return () => window.removeEventListener("bytelight-open-settings-group", reveal);
  }, [id, deskOpen]);
  const toggle = () => {
    setOpen((o) => {
      writeOpen(id, !o);
      return !o;
    });
  };

  if (hidden) return null;
  if (desk) {
    if (desk.open !== id) return null;
    const meta = desk.files[id];
    return (
      <section id={`settings-group-${id}`} className="dk-win dk-swin" data-slot={meta?.slot} data-settings-group={id}>
        <div className="dk-bar" data-desk="">
          <span className="dk-bar-title">{meta?.file ?? title}</span>
          <button type="button" className="dk-apps-back" aria-label={`Close ${title}`} onClick={() => desk.setOpen(null)}>✕</button>
        </div>
        <div className="dk-sbody space-y-8">{children}</div>
      </section>
    );
  }
  return (
    <div className="space-y-4" data-settings-group={id}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={`settings-group-${id}`}
        className={cn("bytelight-theme-panel flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left", colors.panelBorder)}
      >
        <span className="min-w-0 flex-1">
          <span className={cn("block text-[13px] font-bold uppercase tracking-widest", colors.accentText)}>{title}</span>
          <span className={cn("block truncate text-[11px]", colors.textMuted)}>{summary}</span>
        </span>
        {customized && <span className={cn("rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide", colors.panelBorder, colors.accentText)}>Customized</span>}
        <ChevronDown size={18} className={cn("shrink-0 transition-transform duration-200", colors.textMain, open && "rotate-180")} />
      </button>
      {open && (
        <div id={`settings-group-${id}`} className="space-y-8">
          {children}
        </div>
      )}
    </div>
  );
}
