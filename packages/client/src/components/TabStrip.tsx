/**
 * TabStrip — horizontal strip of user-creatable named filter tabs
 * sitting above the Terminal. The 'All' tab is uncloseable; every
 * other tab has hover-revealed pencil + × icons.
 *
 * Gestures are pure client-side: inline-edit create (`+` button
 * spawns a tab in edit mode), inline rename (double-click name or
 * click pencil), delete confirm popover anchored to the ×. No
 * right-click handler is bound — per the slate's gesture-reservation
 * rule, the cockpit-wide right-click story stays open.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFloat } from './tooltip/useFloat';
import styled from 'styled-components';
import { tokens } from './ui';
import { useStore } from '../store/index';
import { ALL_VIEW, DEFAULT_VIEWS } from '@saxonberg/types';
import type { ConsoleTab, FacetFilter } from '@saxonberg/types';
import { facetFilterPasses } from './FacetFilterPanel';
import { prints } from '../store/prints';
import {
  addTab,
  deleteTab,
  renameTab,
  saveFilterSetAsTab,
  setActiveTab,
} from '../store/consoleActions';
import { Tip } from "./tooltip/Tip";
import { hoverDoc } from "./doc/docs";

const ALL_TAB = 'All';

/** A control that rides inside a tab — edit, delete. */
const TabAction = styled.span`
  margin-left: ${tokens.space.xs};
  padding: 0 0.15rem;
  color: ${tokens.color.fgMuted};
  cursor: pointer;

  &:hover {
    color: ${tokens.color.fg};
  }
`;

const TabCount = styled.span`
  margin-left: ${tokens.space.xs};
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.label};
  color: ${tokens.color.fgMuted};
`;

const Strip = styled.div`
  display: flex;
  align-items: stretch;
  gap: ${tokens.space.xs};
  background: ${tokens.color.surfaceMuted};
  border-bottom: 1px solid ${tokens.color.borderMuted};
  padding: ${tokens.space.xs} ${tokens.space.md};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  user-select: none;
`;

const Tab = styled.div<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: ${tokens.space.xs};
  padding: ${tokens.space.xs} ${tokens.space.md};
  background: ${(p) =>
    p.$active ? tokens.color.surface : tokens.color.surfaceAlt};
  color: ${(p) => (p.$active ? tokens.color.fgEmphasis : tokens.color.fg)};
  border: 1px solid
    ${(p) =>
      p.$active ? tokens.color.borderEmphasis : tokens.color.borderMuted};
  border-bottom: ${(p) => (p.$active ? 'none' : '1px solid transparent')};
  border-radius: ${tokens.radius.sm} ${tokens.radius.sm} 0 0;
  cursor: pointer;
  position: relative;
  &:hover .tab-controls {
    visibility: visible;
  }
`;

const TabName = styled.span`
  white-space: nowrap;
`;

const NameInput = styled.input`
  background: ${tokens.color.surfaceSunken};
  color: ${tokens.color.fg};
  border: 1px solid ${tokens.color.borderEmphasis};
  border-radius: ${tokens.radius.sm};
  padding: 0 ${tokens.space.xs};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  width: 8rem;
`;

const Controls = styled.span.attrs({ className: 'tab-controls' })`
  visibility: hidden;
  display: inline-flex;
  gap: ${tokens.space.xs};
  margin-left: ${tokens.space.xs};
`;

const IconButton = styled.button`
  background: transparent;
  color: ${tokens.color.fgMuted};
  border: none;
  padding: 0 ${tokens.space.xs};
  cursor: pointer;
  font-size: ${tokens.font.micro};
  &:hover {
    color: ${tokens.color.fg};
  }
`;

const PlusButton = styled.button`
  background: transparent;
  color: ${tokens.color.fgMuted};
  border: 1px dashed ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  padding: ${tokens.space.xs} ${tokens.space.md};
  cursor: pointer;
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  &:hover {
    color: ${tokens.color.fg};
    border-color: ${tokens.color.fgMuted};
  }
`;

const GearButton = styled.button`
  margin-left: auto;
  background: transparent;
  color: ${tokens.color.fgMuted};
  border: none;
  cursor: pointer;
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.title};
  padding: 0 ${tokens.space.sm};
  &:hover {
    color: ${tokens.color.fg};
  }
`;

const ConfirmPopover = styled.div`
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.borderEmphasis};
  border-radius: ${tokens.radius.md};
  padding: ${tokens.space.md};
  display: flex;
  gap: ${tokens.space.sm};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fg};
  z-index: 80;
  white-space: nowrap;
`;

const ConfirmButton = styled.button`
  background: ${tokens.color.actionBg};
  color: ${tokens.color.fg};
  border: 1px solid ${tokens.color.borderEmphasis};
  border-radius: ${tokens.radius.sm};
  padding: ${tokens.space.xs} ${tokens.space.sm};
  cursor: pointer;
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  &:hover {
    background: ${tokens.color.actionBgHover};
  }
`;

interface TabStripProps {
  onToggleDrawer?: () => void;
  /**
   * Show the shipped presets only — no create, no rename, no delete, no
   * filter drawer.
   *
   * ⚠ The custom-tab machinery is still here and still works; it is
   * simply not what belongs on the play surface. Reported from a real
   * login: *"there's a settings thing but what am I setting? … it's not
   * obvious that I have to go back after hitting + to set my filters."*
   * A control whose effect you can only discover by leaving it and
   * coming back is not a control, and a player choosing what to read
   * should not have to build a tab first.
   */
  presetsOnly?: boolean;
}

export function TabStrip({
  onToggleDrawer,
  presetsOnly = false,
}: TabStripProps = {}) {
  const frames = useStore((s) => s.frames);
  const getTopicDescriptor = useStore((s) => s.getTopicDescriptor);
  /**
   * The one-line hint, for views that arrived with one.
   *
   * ⚠ A hint, not a marker of a category. A view the player renames or
   * composes simply has none, and nothing about the tab looks different
   * for it.
   */
  const noteFor = (name: string): string | undefined =>
    DEFAULT_VIEWS.find((v) => v.name === name)?.note;
  const countFor = (filter: FacetFilter): number =>
    frames.filter((f) => {
      if (!prints(f)) return false;
      const d = getTopicDescriptor(f.topic);
      return facetFilterPasses(filter, {
        address: d.address,
        actor: d.actor,
        weight: d.weight,
        topic: f.topic,
      });
    }).length;
  const clientState = useStore((s) => s.clientState);
  const tabs = (clientState['console.tabs'] as ConsoleTab[] | undefined) ?? [
    { name: ALL_TAB, muted: [] },
  ];
  const active =
    (clientState['console.activeTab'] as string | undefined) ?? ALL_TAB;

  // Inline-edit state. `editingName` is the original name of the
  // tab currently in edit mode (or `null` when none). `pendingNew`
  // is the in-progress new tab — only present between `+` click
  // and Enter/Escape.
  const [editingName, setEditingName] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [pendingNew, setPendingNew] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  // The delete button the confirmation hangs from; the one positioner
  // places it and closes it on a press outside (tooltips W1).
  const [confirmAnchor, setConfirmAnchor] = useState<HTMLElement | null>(null);
  const confirmFloat = useFloat(confirmDelete !== null ? confirmAnchor : null, {
    placement: 'bottom-end',
    onDismiss: () => setConfirmDelete(null),
  });

  useEffect(() => {
    if (editingName !== null || pendingNew !== null) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editingName, pendingNew]);


  function startCreate() {
    setPendingNew('');
    setEditValue('');
  }

  function commitNew() {
    if (pendingNew === null) return;
    const name = editValue.trim();
    if (name) {
      addTab(name);
      setActiveTab(name);
    }
    setPendingNew(null);
    setEditValue('');
  }

  /**
   * ⚠ Create AND activate AND open the editor, in one gesture.
   *
   * The old `+` made an empty tab and stopped, leaving the player to
   * work out that they had to select it and then find a separate gear
   * before it meant anything — reported as *"it's not obvious that I
   * have to go back after hitting + to set my filters."* A control
   * whose effect you can only discover by leaving it and coming back
   * is not a control.
   */
  function commitNewView() {
    if (pendingNew === null) return;
    const name = editValue.trim();
    setPendingNew(null);
    setEditValue('');
    if (!name) return;
    // Upserts by name, and activates. A brand-new view starts empty —
    // showing everything — so the editor opens on a view whose count
    // matches `All`, and every narrowing is visible as it happens.
    saveFilterSetAsTab(name, {});
    onToggleDrawer?.();
  }

  function cancelNew() {
    setPendingNew(null);
    setEditValue('');
  }

  function startRename(name: string) {
    setEditingName(name);
    setEditValue(name);
  }

  function commitRename() {
    if (editingName === null) return;
    const value = editValue.trim();
    if (value && value !== editingName) {
      renameTab(editingName, value);
    }
    setEditingName(null);
    setEditValue('');
  }

  function cancelRename() {
    setEditingName(null);
    setEditValue('');
  }

  if (presetsOnly) {
    /*
     * ⭐⭐ **One list, one mechanism.** Every tab here is a view the
     * player owns: select it, edit it, rename it, delete it. Some of
     * them arrived pre-made — that is the ONLY thing that was ever
     * different about `All`, `Chat` and `Diag`, and after seeding it
     * is not a difference at all.
     *
     * It shipped the other way for one pass: three shipped views that
     * could not be touched, sitting in the same strip as one that
     * could, and selecting a shipped one re-applied its filter from
     * code so any edit vanished. Reported exactly as it looked —
     * *"'forge watch' I can edit but aether and diag I can't? I thought
     * a filter was a filter."*
     */
    return (
      <Strip data-testid="tab-strip">
        {/*
          ⚠⚠ **`All` is not in `tabs`, and that is the encoding.**

          It is the ABSENCE of a filter, not a filter that happens to
          pass everything — so there is nothing in it to edit and
          nothing to delete, and it carries no `⋯` or `×` for the same
          reason a blank page has no undo. Storing it as a locked ROW
          among editable rows would be a special case; a structural
          first entry that is simply a different kind of thing is not.

          It is also the floor: deleting your last view leaves this, so
          the player can never end up with nowhere to look.
        */}
        <Tip tip={hoverDoc("Everything, unfiltered")}><Tab
          $active={active === ALL_VIEW}
          data-testid={`tab-${ALL_VIEW}`}
          onClick={() => setActiveTab(ALL_VIEW)}
        >
          {ALL_VIEW}
          <TabCount data-testid={`tab-count-${ALL_VIEW}`}>
            {frames.length}
          </TabCount>
        </Tab></Tip>
        {tabs
          .filter((tab) => tab.name !== ALL_VIEW)
          .map((tab) => (
          <Tip key={tab.name} tip={hoverDoc(noteFor(tab.name))}><Tab
            $active={tab.name === active}
            data-testid={`tab-${tab.name}`}
            onClick={() => setActiveTab(tab.name)}
          >
            {tab.name}
            {/*
              ⚠ **Derived at render, over the WHOLE buffer** — never
              tracked beside it, and never counted from an
              already-filtered list. That is also what makes a view
              retroactive: the count and the contents are the same
              predicate applied to the same frames, so changing a view
              re-sorts your history instead of only affecting what
              arrives next.
            */}
            <TabCount data-testid={`tab-count-${tab.name}`}>
              {countFor(tab.facets ?? {})}
            </TabCount>
            {/*
              ⭐ Edit and delete ride the ACTIVE view only. A row of
              controls on every tab is noise; on the one you are looking
              at they are exactly where you reach for them.
            */}
            {tab.name === active && onToggleDrawer && (
              <TabAction
                aria-label={`Edit ${tab.name}`}
                data-testid={`tab-edit-${tab.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleDrawer();
                }}
              >
                ⋯
              </TabAction>
            )}
            {tab.name === active && (
              <TabAction
                aria-label={`Delete ${tab.name}`}
                data-testid={`tab-delete-${tab.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  deleteTab(tab.name);
                }}
              >
                ×
              </TabAction>
            )}
          </Tab></Tip>
        ))}
        {pendingNew !== null ? (
          <Tab $active={false} data-testid="tab-new-pending">
            <NameInput
              ref={editInputRef}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onBlur={commitNewView}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitNewView();
                else if (e.key === 'Escape') cancelNew();
              }}
              placeholder="Name this view"
              data-testid="tab-new-input"
            />
          </Tab>
        ) : (
          <Tip tip={hoverDoc("Compose a view of your own")}><PlusButton
            onClick={startCreate}
            aria-label="New view"
            data-testid="tab-add"
          >
            +
          </PlusButton></Tip>
        )}
      </Strip>
    );
  }

  return (
    <Strip data-testid="tab-strip">
      {tabs.map((tab) => {
        const isActive = tab.name === active;
        const isEditing = editingName === tab.name;
        const isAll = tab.name === ALL_TAB;
        return (
          <Tab
            key={tab.name}
            $active={isActive}
            data-testid={`tab-${tab.name}`}
            onClick={() => {
              if (isEditing) return;
              setActiveTab(tab.name);
            }}
            onDoubleClick={() => {
              if (!isEditing) startRename(tab.name);
            }}
          >
            {isEditing ? (
              <NameInput
                ref={editInputRef}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  else if (e.key === 'Escape') cancelRename();
                }}
                onClick={(e) => e.stopPropagation()}
                data-testid="tab-rename-input"
              />
            ) : (
              <TabName>{tab.name}</TabName>
            )}
            {!isEditing && (
              <Controls>
                <IconButton
                  onClick={(e) => {
                    e.stopPropagation();
                    startRename(tab.name);
                  }}
                  aria-label="Rename"
                  data-testid={`tab-rename-${tab.name}`}
                >
                  ✎
                </IconButton>
                {!isAll && (
                  <IconButton
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmAnchor(e.currentTarget);
                      setConfirmDelete(tab.name);
                    }}
                    aria-label="Delete"
                    data-testid={`tab-delete-${tab.name}`}
                  >
                    ×
                  </IconButton>
                )}
              </Controls>
            )}
            {confirmDelete === tab.name && confirmAnchor && createPortal(
              <ConfirmPopover
                ref={confirmFloat.ref}
                style={confirmFloat.style}
                data-testid="tab-delete-confirm"
                onClick={(e) => e.stopPropagation()}
              >
                Delete &quot;{tab.name}&quot;?
                <ConfirmButton
                  onClick={() => {
                    deleteTab(tab.name);
                    setConfirmDelete(null);
                  }}
                  data-testid="tab-delete-confirm-yes"
                >
                  Delete
                </ConfirmButton>
                <ConfirmButton
                  onClick={() => setConfirmDelete(null)}
                  data-testid="tab-delete-confirm-no"
                >
                  Cancel
                </ConfirmButton>
              </ConfirmPopover>,
              confirmAnchor.ownerDocument.body,
            )}
          </Tab>
        );
      })}
      {pendingNew !== null ? (
        <Tab $active={false} data-testid="tab-new-pending">
          <NameInput
            ref={editInputRef}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onBlur={commitNew}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitNew();
              else if (e.key === 'Escape') cancelNew();
            }}
            placeholder="Tab name"
            data-testid="tab-new-input"
          />
        </Tab>
      ) : (
        <PlusButton
          onClick={startCreate}
          aria-label="Add tab"
          data-testid="tab-add"
        >
          +
        </PlusButton>
      )}
      {onToggleDrawer && (
        <GearButton
          onClick={onToggleDrawer}
          aria-label="Open filter drawer"
          data-testid="tab-gear"
        >
          ⚙
        </GearButton>
      )}
    </Strip>
  );
}
