"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, Briefcase, Sparkles, Brain, Pin, PinOff } from "lucide-react";
import { useAppContext } from "@/context/AppContext";

const NAV_ITEMS = [
  { href: "/screener", label: "Screener", icon: LayoutGrid },
  { href: "/workspace", label: "Workspace", icon: Briefcase },
  { href: "/optic", label: "Optic", icon: Sparkles },
  { href: "/strategy", label: "Strategy", icon: Brain },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { lastScrapeTime } = useAppContext();

  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    setPinned(localStorage.getItem("cr-sidebar-pinned") === "true");
  }, []);

  const togglePin = () => {
    const next = !pinned;
    setPinned(next);
    localStorage.setItem("cr-sidebar-pinned", String(next));
  };

  const expanded = pinned || hovered;

  const syncLabel = lastScrapeTime
    ? `SYNCED ${lastScrapeTime.toLocaleTimeString("en-US", { hour12: false })}`
    : null;

  return (
    <aside
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative flex flex-col h-full bg-terminal-surface border-r border-terminal-border z-40 shrink-0"
      style={{
        width: expanded ? 200 : 56,
        transition: "width 200ms ease",
      }}
    >
      {/* Logo / Brand */}
      <div className="flex items-center h-14 px-4 border-b border-terminal-border overflow-hidden"
        style={{ justifyContent: expanded ? "flex-start" : "center", paddingLeft: expanded ? 16 : 0, paddingRight: expanded ? 12 : 0 }}
      >
        <span
          className="text-terminal-accent font-mono font-bold text-lg shrink-0"
          style={{
            width: expanded ? "auto" : 56,
            display: "inline-flex",
            justifyContent: "center",
          }}
        >
          ◈
        </span>
        {expanded && (
          <>
            <span className="ml-2 font-mono text-sm text-terminal-accent font-semibold whitespace-nowrap">
              CR
            </span>
            <button
              onClick={togglePin}
              className="ml-auto shrink-0 p-1.5 rounded text-terminal-muted hover:text-terminal-accent hover:bg-terminal-surface2/50 transition-colors"
              title={pinned ? "Unpin sidebar" : "Pin sidebar"}
            >
              {pinned ? <PinOff size={14} /> : <Pin size={14} />}
            </button>
          </>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-3 space-y-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center h-10 px-4 gap-3 transition-colors ${
                active
                  ? "border-l-2 border-terminal-accent text-terminal-accent bg-terminal-surface2/50"
                  : "border-l-2 border-transparent text-terminal-muted hover:text-white hover:bg-terminal-surface2/30"
              }`}
            >
              <Icon size={18} className="shrink-0" />
              <span
                className="text-xs font-medium whitespace-nowrap"
                style={{
                  opacity: expanded ? 1 : 0,
                  width: expanded ? "auto" : 0,
                  overflow: "hidden",
                  transition: "opacity 200ms ease",
                }}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* Sync status footer */}
      <div className="p-3 border-t border-terminal-border">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          {expanded && lastScrapeTime && (
            <span className="text-[10px] font-mono text-terminal-muted truncate">
              {syncLabel}
            </span>
          )}
        </div>
      </div>
    </aside>
  );
}
