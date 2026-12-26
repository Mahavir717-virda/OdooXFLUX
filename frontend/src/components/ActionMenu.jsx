import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';

/**
 * Reusable row action dropdown menu styled to match Dharti Agri's light organic theme.
 * Renders in a portal so it is never clipped inside scrollable tables or cards.
 *
 * items: Array<{
 *   type?: 'separator',
 *   label?: string,
 *   icon?: LucideIcon,
 *   variant?: 'default' | 'destructive',
 *   disabled?: boolean,
 *   title?: string,
 *   onClick?: () => void,
 * }>
 */
export default function ActionMenu({
  items = [],
  label = 'Actions',
  showLabel = false,
  align = 'right',
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, ready: false });
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const visibleItems = items.filter(Boolean);

  // Position menu below trigger (flips upward if near bottom edge of viewport)
  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !menuRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuRect = menuRef.current.getBoundingClientRect();
    const gap = 6;
    const pad = 8;

    let top = rect.bottom + gap;
    if (top + menuRect.height > window.innerHeight - pad && rect.top - gap - menuRect.height > pad) {
      top = rect.top - gap - menuRect.height;
    }

    let left = align === 'left' ? rect.left : rect.right - menuRect.width;
    if (left < pad) left = pad;
    if (left + menuRect.width > window.innerWidth - pad) {
      left = window.innerWidth - menuRect.width - pad;
    }

    setCoords({ top, left, ready: true });
  }, [open, align, visibleItems.length]);

  // Close on outside click, Escape, scroll, or resize
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleClose = () => setOpen(false);

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('resize', handleClose);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('resize', handleClose);
    };
  }, [open]);

  if (visibleItems.length === 0) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`action-menu-trigger${open ? ' action-menu-trigger--open' : ''}${showLabel ? ' action-menu-trigger--labeled' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation();
          setCoords((prev) => ({ ...prev, ready: false }));
          setOpen((prev) => !prev);
        }}
      >
        {showLabel ? <span>{label}</span> : <MoreHorizontal size={16} />}
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            className="action-menu-content"
            style={{
              top: coords.top,
              left: coords.left,
              visibility: coords.ready ? 'visible' : 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {visibleItems.map((item, idx) => {
              if (item.type === 'separator') {
                return <div key={`sep-${idx}`} role="separator" className="action-menu-separator" />;
              }
              const Icon = item.icon;
              const isDestructive = item.variant === 'destructive';
              return (
                <button
                  key={`${item.label}-${idx}`}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  title={item.title}
                  className={`action-menu-item${isDestructive ? ' action-menu-item--destructive' : ''}`}
                  onClick={() => {
                    if (item.disabled) return;
                    setOpen(false);
                    item.onClick?.();
                  }}
                >
                  {Icon && <Icon size={15} className="action-menu-icon" />}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
}
