"use client";

import { ModalDialog } from "@/components/ui/ModalDialog";
import { useBoardStore } from "@/store/board-store";
import { useUiStore } from "@/store/ui-store";
import { Compass, Download, FolderPlus, ListChecks, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

interface CommandMenuProps {
  onExportJson: () => void;
}

interface CommandItem {
  id: string;
  group: "action" | "node";
  label: string;
  shortcut?: string;
  statusLabel?: string;
  onSelect: () => void;
}

export function CommandMenu({ onExportJson }: CommandMenuProps) {
  const isCommandOpen = useUiStore((s) => s.isCommandOpen);
  const setCommandOpen = useUiStore((s) => s.setCommandOpen);
  const setActiveView = useUiStore((s) => s.setActiveView);
  const setLauncherOpen = useUiStore((s) => s.setLauncherOpen);
  const requestLocateOnCanvas = useUiStore((s) => s.requestLocateOnCanvas);

  const nodes = useBoardStore((s) => s.nodes);
  const evaluation = useBoardStore((s) => s.evaluation);

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isCommandOpen) return;
    setQuery("");
    setActiveIndex(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 10);
    return () => clearTimeout(timer);
  }, [isCommandOpen]);

  const matchingNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nodes
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.summary.toLowerCase().includes(q))
      .slice(0, 8);
  }, [nodes, query]);

  const close = () => setCommandOpen(false);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [];
    if (!query.trim()) {
      list.push(
        {
          id: "cmd-view-canvas",
          group: "action",
          label: "Switch to Map canvas",
          shortcut: "1",
          onSelect: () => {
            setActiveView("canvas");
            setCommandOpen(false);
          },
        },
        {
          id: "cmd-view-quests",
          group: "action",
          label: "Switch to Active Quests",
          shortcut: "2",
          onSelect: () => {
            setActiveView("quests");
            setCommandOpen(false);
          },
        },
        {
          id: "cmd-new-template",
          group: "action",
          label: "New map from template or JSON",
          onSelect: () => {
            setCommandOpen(false);
            setLauncherOpen(true);
          },
        },
        {
          id: "cmd-export-json",
          group: "action",
          label: "Export portable .aptrail.json",
          onSelect: () => {
            onExportJson();
            setCommandOpen(false);
          },
        },
      );
    }

    for (const n of matchingNodes) {
      const st = evaluation.evaluations[n.id]?.computedState ?? "locked";
      list.push({
        id: `cmd-node-${n.id}`,
        group: "node",
        label: n.title,
        statusLabel: st.replace("_", " "),
        onSelect: () => {
          requestLocateOnCanvas(n.id);
          setCommandOpen(false);
        },
      });
    }
    return list;
  }, [
    query,
    matchingNodes,
    evaluation.evaluations,
    setActiveView,
    setCommandOpen,
    setLauncherOpen,
    onExportJson,
    requestLocateOnCanvas,
  ]);

  const clampedIndex = items.length > 0 ? Math.min(activeIndex, items.length - 1) : -1;
  const activeItem = clampedIndex >= 0 ? items[clampedIndex] : undefined;

  const actionItems = items.filter((item) => item.group === "action");
  const nodeItems = items.filter((item) => item.group === "node");

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (items.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === "Enter" && activeItem) {
      e.preventDefault();
      activeItem.onSelect();
    }
  };

  const renderActionIcon = (id: string) => {
    if (id === "cmd-view-canvas") return <Compass className="h-4 w-4 text-muted" />;
    if (id === "cmd-view-quests") return <ListChecks className="h-4 w-4 text-muted" />;
    if (id === "cmd-new-template") return <FolderPlus className="h-4 w-4 text-muted" />;
    return <Download className="h-4 w-4 text-muted" />;
  };

  return (
    <ModalDialog
      isOpen={isCommandOpen}
      onClose={close}
      titleId="command-menu-title"
      maxWidthClass="max-w-lg"
      backdropPaddingClass="items-start px-4 pt-[12vh]"
    >
      <h2 id="command-menu-title" className="sr-only">
        Command palette
      </h2>
      <div className="flex items-center gap-2.5 border-b border-hairline px-4 py-3.5">
        <Search className="h-4 w-4 text-muted" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          aria-controls="command-menu-listbox"
          aria-activedescendant={activeItem?.id}
          aria-label="Search commands and milestones"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder="Jump to node or run command..."
          className="w-full bg-transparent text-sm text-ink placeholder-muted focus:outline-none"
        />
        <kbd className="font-mono-tabular rounded-md border border-ink/12 bg-panel px-1.5 py-0.5 text-[11px] font-medium text-muted dark:bg-subtle">
          Esc
        </kbd>
      </div>

      <div id="command-menu-listbox" className="max-h-[60vh] overflow-y-auto p-2">
        {actionItems.length > 0 && (
          <div className="mb-2">
            <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              Actions
            </div>
            {actionItems.map((item) => {
              const isActive = activeItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  id={item.id}
                  type="button"
                  aria-current={isActive ? "true" : undefined}
                  onMouseEnter={() => {
                    const idx = items.findIndex((i) => i.id === item.id);
                    if (idx >= 0) setActiveIndex(idx);
                  }}
                  onClick={item.onSelect}
                  className={`btn-press flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium text-ink ${
                    isActive ? "bg-hover ring-1 ring-ink/15" : "hover:bg-hover"
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    {renderActionIcon(item.id)}
                    {item.label}
                  </span>
                  {item.shortcut && (
                    <kbd className="font-mono-tabular rounded bg-subtle px-1.5 py-0.5 text-[11px] text-muted">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div>
          <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Map nodes
          </div>
          {nodeItems.length === 0 ? (
            <p className="px-2.5 py-4 text-[13px] text-muted">
              No nodes match &ldquo;{query}&rdquo;.
            </p>
          ) : (
            nodeItems.map((item) => {
              const isActive = activeItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  id={item.id}
                  type="button"
                  aria-current={isActive ? "true" : undefined}
                  onMouseEnter={() => {
                    const idx = items.findIndex((i) => i.id === item.id);
                    if (idx >= 0) setActiveIndex(idx);
                  }}
                  onClick={item.onSelect}
                  className={`btn-press flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-ink ${
                    isActive ? "bg-hover ring-1 ring-ink/15" : "hover:bg-hover"
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  <span className="font-mono-tabular ml-2 shrink-0 text-[11px] font-normal text-muted">
                    {item.statusLabel}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
