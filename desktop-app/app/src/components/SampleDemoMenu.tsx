import { ChevronDown, Sparkles } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { OFFLINE_DEMO_OPTIONS, type OfflineDemoId } from "../offlineDemo";

type MenuPos = { top: number; left: number; width: number };

export function SampleDemoMenu({
  disabled,
  busyLabel,
  onSelect
}: {
  disabled?: boolean;
  busyLabel?: string;
  onSelect: (id: OfflineDemoId) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<MenuPos | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  function updatePosition() {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const preferred = Math.max(rect.width, 300);
    const maxWidth = Math.min(preferred, window.innerWidth - 24);
    let left = rect.left;
    if (left + maxWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - 12 - maxWidth);
    }
    setPos({
      top: rect.bottom + 6,
      left,
      width: maxWidth
    });
  }

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    updatePosition();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onReposition = () => updatePosition();
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open]);

  return (
    <div className="demo-menu" ref={menuRef}>
      <button
        ref={triggerRef}
        type="button"
        className="demo-menu-trigger"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="menu"
        title="选择示例：主题与计量模型"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="demo-menu-trigger-side demo-menu-trigger-left" aria-hidden="true">
          <Sparkles size={16} />
        </span>
        <span className="demo-menu-trigger-label">{busyLabel || "示例"}</span>
        <span className="demo-menu-trigger-side demo-menu-trigger-right" aria-hidden="true">
          <ChevronDown className="demo-menu-chevron" size={14} />
        </span>
      </button>
      {open && pos
        ? createPortal(
            <div
              ref={listRef}
              className="demo-menu-list demo-menu-list-portal"
              role="menu"
              style={{ top: pos.top, left: pos.left, width: pos.width }}
            >
              {OFFLINE_DEMO_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  className="demo-menu-item"
                  disabled={disabled}
                  onClick={() => {
                    setOpen(false);
                    onSelect(item.id);
                  }}
                >
                  <strong>主题：{item.theme}</strong>
                  <span>计量模型：{item.model}</span>
                  <span>{item.blurb}</span>
                </button>
              ))}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
