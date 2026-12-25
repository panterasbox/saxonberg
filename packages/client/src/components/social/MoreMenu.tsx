/**
 * MoreMenu — a post's, a comment's or a chat line's rarer controls folded
 * behind ⋯ (forums W12b, owner-approved: Reddit style). The common ones —
 * Reply, Quote, React — stay on the bar; edit, history, retract and the
 * holder's and moderator's controls open from here.
 *
 * ⭐ Each item is the same control the bar drew before — the same
 * `data-control` and command — moved; a menu item says its word, so its
 * tooltip stays on the bar's version only.
 * Keyboard: Enter or Space opens it and focuses the first item (a click
 * opens it and leaves focus on ⋯), the arrows
 * move, Escape closes and gives focus back to ⋯, Tab leaves it.
 */

import React from "react";
import styled from "styled-components";
import { tokens } from "../ui";
import { Icon } from "../ui/icons/Icon";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";

const Wrap = styled.span`
  position: relative;
  display: inline-flex;
`;

const MoreButton = styled.button`
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 30px;
  min-height: 30px;
  padding: 0 ${tokens.space.xs};
  background: none;
  border: none;
  border-radius: ${tokens.radius.sm};
  color: ${tokens.color.fgDim};
  cursor: pointer;
  &:hover,
  &[aria-expanded="true"] {
    background: ${tokens.color.actionBgHover};
    color: ${tokens.color.fg};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
`;

const Panel = styled.div<{ $up: boolean }>`
  position: absolute;
  ${(p) => (p.$up ? "bottom: calc(100% + 4px);" : "top: calc(100% + 4px);")}
  right: 0;
  z-index: 20;
  min-width: 11rem;
  display: flex;
  flex-direction: column;
  padding: ${tokens.space.xs};
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.borderEmphasis};
  border-radius: ${tokens.radius.md};
  box-shadow: 0 6px 18px ${tokens.color.shadow};
  /* A menu item fills the row: the bar's buttons, stacked. */
  & [role="menuitem"] {
    justify-content: flex-start;
    width: 100%;
  }
`;

export interface MoreMenuProps {
  /** The folded controls, each already a button (a `role="menuitem"` is added). */
  items: readonly React.ReactElement[];
  /** Open upward (a line near the foot of its pane). */
  up?: boolean;
  /** Told when the menu opens or closes — a hover menu stays up while it is open. */
  onOpenChange?: (open: boolean) => void;
}

export function MoreMenu({ items, up = false, onOpenChange }: MoreMenuProps): React.ReactElement | null {
  const [open, setOpenState] = React.useState(false);
  // Opens upward when ⋯ sits low in the window (a line by the composer).
  const [flip, setFlip] = React.useState(false);
  const wrap = React.useRef<HTMLSpanElement | null>(null);
  const button = React.useRef<HTMLButtonElement | null>(null);
  const told = React.useRef(onOpenChange);
  told.current = onOpenChange;
  const setOpen = React.useCallback((next: boolean) => {
    setOpenState(next);
    told.current?.(next);
  }, []);
  const menuItems = (): HTMLElement[] =>
    Array.from(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  // Opened from the keyboard, focus moves into the menu; a click leaves it on ⋯.
  const byKeyboard = React.useRef(false);
  React.useEffect(() => {
    if (!open) return;
    if (byKeyboard.current) menuItems()[0]?.focus();
    const away = (e: MouseEvent): void => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open, setOpen]);

  if (items.length === 0) return null;
  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (!open) return;
    const all = menuItems();
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      all[(at + 1) % all.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      all[(at - 1 + all.length) % all.length]?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };
  return (
    <Wrap ref={wrap} onKeyDown={onKeyDown}>
      <Tip tip={controlDoc("More", undefined, "More things you can do with this.")}>
        <MoreButton
          ref={button}
          type="button"
          data-control="more"
          aria-label="More"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={(e) => {
            byKeyboard.current = e.detail === 0;
            const r = button.current?.getBoundingClientRect();
            setFlip(r !== undefined && r.bottom > window.innerHeight * 0.6);
            setOpen(!open);
          }}
        >
          <Icon name="post.more" label="More" size={18} decorative />
        </MoreButton>
      </Tip>
      {open ? (
        <Panel role="menu" aria-label="More" $up={up || flip} onClick={() => setOpen(false)}>
          {items.map((item, i) => (
            <React.Fragment key={i}>{withMenuRole(item)}</React.Fragment>
          ))}
        </Panel>
      ) : null}
    </Wrap>
  );
}

/**
 * The control itself as a menu item: its button takes `role="menuitem"`.
 * ⚠ Its tooltip is dropped here — a menu item says its word, and a tooltip
 * opening under one item covered the items beneath it (W12b walk). The
 * command still previews in the status bar on hover.
 */
function withMenuRole(el: React.ReactElement): React.ReactElement {
  const props = el.props as { children?: React.ReactNode; "data-control"?: string };
  if (props["data-control"] !== undefined) return React.cloneElement(el, { role: "menuitem" } as never);
  const child = React.Children.only(props.children) as React.ReactElement;
  return React.cloneElement(child, { role: "menuitem" } as never);
}
