/**
 * CmsEditor — the editor card: header + save bar + the lazy Monaco.
 *
 * Header shows `tree:path` (the tree as the explorer names it), then
 * ` · read only` when the read says the reader may not write it (cms D4 —
 * a hint: the editor stays editable and a save is decided at the write),
 * **Open as card** when the read names the command that opens the leaf as
 * its own card (cms D4b), and the node kind. A document has a line of its own
 * under the header: its kind and its owner, which are read and never edited —
 * the body is the only part a person writes here. The Save button is
 * disabled unless the draft is dirty and shows a spinner while saving;
 * on success it surfaces the go-live note (`reloadDetail`), on failure
 * the mapped `CmsErrorBody.message` inline — never a silent no-op
 * (acceptance criterion). Monaco loads lazily via {@link MonacoLazy} so
 * its bundle is fetched only when this card first shows a leaf.
 */

import React from "react";
import styled from "styled-components";
import type { CmsBackend } from "@saxonberg/types";
import { useStore } from "../../store/index";
import { websocketClient } from "../../services/websocket";
import { MonacoLazy } from "./MonacoLazy";
import { StudioForm } from "./studio/StudioForm";
import { tokens } from "../ui";
import { Tip } from "../tooltip/Tip";
import { hoverDoc } from "../doc/docs";

const Card = styled.div`
  display: flex;
  flex-direction: column;
  /* ⚠ No height of its own: stretched by its row, which is what gives the
     editor below a height to fill. 100% of a card sized by its content is
     nothing, and the editor was one line tall. */
  flex: 1;
  min-width: 0;
  background: ${tokens.color.surfaceSunken};
`;

/*
 * ⭐ The header WRAPS (owner, cms /finalize): when the path and the buttons
 * do not fit one line, the buttons take the next, so the path reads whole
 * and the read only chip is never under a button. Only a path wider than
 * the whole card is cut short.
 */
const Header = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${tokens.space.sm} ${tokens.space.md};
  padding: ${tokens.space.sm} ${tokens.space.md};
  border-bottom: 1px solid ${tokens.color.borderMuted};
  background: ${tokens.color.surface};
`;

const PathLabel = styled.span`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fg};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

/** The tree each backend is called by, as the explorer's roots name it. */
const TREE_NAME: Readonly<Record<CmsBackend, string>> = {
  content: "content",
  source: "source",
  document: "documents",
};

const Where = styled.span`
  display: flex;
  align-items: center;
  gap: ${tokens.space.xs};
  min-width: 0;
  max-width: 100%;
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgMuted};
`;

const ReadOnlyChip = styled.span`
  flex: none;
  padding: 0 ${tokens.space.xs};
  border: 1px solid ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.md};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.micro};
  color: ${tokens.color.fgMuted};
`;

const Kind = styled.span`
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.micro};
  color: ${tokens.color.fgMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

/** What the record says beside its body: read, never edited here. */
const Facts = styled.dl`
  display: flex;
  flex-wrap: wrap;
  gap: ${tokens.space.xs} ${tokens.space.lg};
  margin: 0;
  padding: ${tokens.space.xs} ${tokens.space.md};
  border-bottom: 1px solid ${tokens.color.borderMuted};
  background: ${tokens.color.surface};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fg};
`;

const Fact = styled.div`
  display: flex;
  gap: ${tokens.space.xs};

  & > dt {
    color: ${tokens.color.fgMuted};
  }

  & > dd {
    margin: 0;
  }
`;

const Actions = styled.div`
  display: flex;
  align-items: center;
  gap: ${tokens.space.md};
  flex: none;
  margin-left: auto;
`;

const Notice = styled.span`
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.micro};
  color: ${tokens.color.accent};
  max-width: 22rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SaveButton = styled.button`
  background: ${tokens.color.primary};
  border: none;
  border-radius: ${tokens.radius.md};
  color: ${tokens.color.fg};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  padding: ${tokens.space.xs} ${tokens.space.lg};
  cursor: pointer;

  &:hover:not(:disabled) {
    background: ${tokens.color.primaryHover};
  }

  &:disabled {
    background: ${tokens.color.actionBg};
    color: ${tokens.color.fgMuted};
    cursor: default;
  }
`;

const Tabs = styled.div`
  display: flex;
  align-items: center;
  gap: ${tokens.space.xs};
  flex: none;
`;

const Tab = styled.button<{ $active: boolean }>`
  background: ${(p) =>
    p.$active ? tokens.color.surfaceAlt : "transparent"};
  border: 1px solid
    ${(p) => (p.$active ? tokens.color.borderEmphasis : "transparent")};
  border-radius: ${tokens.radius.md};
  color: ${(p) => (p.$active ? tokens.color.fg : tokens.color.fgMuted)};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  padding: ${tokens.space.xs} ${tokens.space.md};
  cursor: pointer;

  &:hover {
    color: ${tokens.color.fg};
  }
`;

const ErrorBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${tokens.space.md};
  padding: ${tokens.space.sm} ${tokens.space.md};
  background: ${tokens.color.surfaceAlt};
  border-bottom: 1px solid ${tokens.color.danger};
  color: ${tokens.color.danger};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
`;

const ErrorDismiss = styled.button`
  background: transparent;
  border: none;
  color: ${tokens.color.danger};
  cursor: pointer;
  font-size: ${tokens.font.body};
  line-height: 1;
`;

const EditorBody = styled.div`
  flex: 1;
  min-height: 0;
`;

const Empty = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  color: ${tokens.color.fgMuted};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  font-style: italic;
`;

export const CmsEditor: React.FC = () => {
  const open = useStore((s) => s.cms.open);
  const draft = useStore((s) => s.cms.draft);
  const dirty = useStore((s) => s.cms.dirty);
  const saving = useStore((s) => s.cms.saving);
  const error = useStore((s) => s.cms.error);
  const notice = useStore((s) => s.cms.notice);
  const cmsEditDraft = useStore((s) => s.cmsEditDraft);
  const cmsSave = useStore((s) => s.cmsSave);
  const cmsCloseError = useStore((s) => s.cmsCloseError);
  const studioDescribe = useStore((s) => s.studioDescribe);
  const studioLoadData = useStore((s) => s.studioLoadData);
  const studioSerialize = useStore((s) => s.studioSerialize);

  // The Studio composer is offered only for a content leaf whose template
  // has a backing `class` (the composer describes that class's schema).
  const studioEligible =
    !!open && open.backend === "content" && !!open.templateMeta?.class;

  // Editor mode is per-open-leaf UI state: `raw` (Monaco over the body)
  // vs `studio` (the schema-driven form over the same `template.data`).
  const [mode, setMode] = React.useState<"raw" | "studio">("raw");
  // Reset to raw whenever the open leaf changes.
  const openKey = open ? `${open.backend}:${open.path}` : null;
  React.useEffect(() => {
    setMode("raw");
  }, [openKey]);

  const enterStudio = React.useCallback(() => {
    if (!open || !open.templateMeta?.class) return;
    setMode("studio");
    void studioDescribe(open.templateMeta.class, open.path);
    studioLoadData(open.body);
  }, [open, studioDescribe, studioLoadData]);

  // In Studio mode, the save serializes the form overlay through the SAME
  // content-write path the raw editor uses, then adopts the serialized
  // string as the new baseline (both the CMS draft and the studio base).
  const saveStudio = React.useCallback(async () => {
    const body = studioSerialize();
    cmsEditDraft(body);
    await cmsSave();
    studioLoadData(body);
  }, [studioSerialize, cmsEditDraft, cmsSave, studioLoadData]);

  // Step into the sandbox from the editor. This rides the COMMAND BUS,
  // like the forum cards' buttons and like every other clickable in the
  // client: it sends the same `go wardrobe` the player could type, over
  // the game tab's existing socket.
  //
  // It deliberately has no endpoint of its own. The REST route it used
  // to call (`POST /api/sandbox/test-session` → `launchTestSession`)
  // was `SandboxApi.enter` under a different name — there is no such
  // act as "launching a session". A session is bookkeeping that exists
  // BECAUSE a body is on the far side of a door; crossing the threshold
  // is the whole of it, and the last occupant walking out ends it.
  //
  // So the button operates a door, and needs the player to be standing
  // at one. When they aren't, the ordinary refusal comes back over the
  // bus, in-fiction, exactly as if they had typed it — no special
  // error path, nothing for this component to interpret.
  const testInHolodeck = React.useCallback(() => {
    websocketClient.sendCommand("go wardrobe");
  }, []);

  // Studio-mode dirtiness: the serialized overlay diverges from the
  // persisted body. (Computed at render; cheap for the small field set.)
  const studioDirty =
    mode === "studio" && !!open && studioSerialize() !== open.body;

  if (!open) {
    return (
      <Card>
        {error && (
          <ErrorBar role="alert">
            <span>{error}</span>
            <ErrorDismiss onClick={cmsCloseError} aria-label="Dismiss error">
              ×
            </ErrorDismiss>
          </ErrorBar>
        )}
        <Empty>Select a leaf in the explorer to read it.</Empty>
      </Card>
    );
  }

  return (
    <Card>
      <Header>
        <Where data-testid="cms-editor-where">
          <Tip tip={hoverDoc(`${TREE_NAME[open.backend]}:${open.path}`)}><PathLabel data-testid="cms-editor-path">
            {TREE_NAME[open.backend]}:{open.path}
          </PathLabel></Tip>
          {!open.writable && (
            <>
              {" · "}
              <ReadOnlyChip data-testid="cms-read-only">read only</ReadOnlyChip>
            </>
          )}
        </Where>
        <Actions>
          {notice && !error && <Notice>{notice}</Notice>}
          {studioEligible && (
            <Tabs role="tablist" aria-label="Editor mode">
              <Tab
                type="button"
                role="tab"
                aria-selected={mode === "raw"}
                $active={mode === "raw"}
                onClick={() => setMode("raw")}
              >
                Raw JSON
              </Tab>
              <Tab
                type="button"
                role="tab"
                aria-selected={mode === "studio"}
                $active={mode === "studio"}
                onClick={enterStudio}
              >
                Studio
              </Tab>
            </Tabs>
          )}
          {open.card !== undefined && (
            <SaveButton
              type="button"
              onClick={() => websocketClient.sendCommand(open.card!)}
            >
              Open as card
            </SaveButton>
          )}
          {open.documentKind === undefined && <Kind>{open.kind}</Kind>}
          <Tip tip={hoverDoc("Step through the wardrobe into your circle (sends: go wardrobe)")}><SaveButton
            type="button"
            onClick={testInHolodeck}
          >
            Test in holodeck
          </SaveButton></Tip>
          <SaveButton
            onClick={() =>
              mode === "studio" ? void saveStudio() : void cmsSave()
            }
            disabled={saving || (mode === "studio" ? !studioDirty : !dirty)}
          >
            {saving ? "Saving…" : "Save"}
          </SaveButton>
        </Actions>
      </Header>
      {open.documentKind !== undefined && (
        <Facts data-testid="cms-editor-facts">
          <Fact>
            <dt>Kind</dt>
            <dd>{open.documentKind.title}</dd>
          </Fact>
          {open.owner !== undefined && (
            <Fact>
              <dt>Owner</dt>
              <dd>{open.owner}</dd>
            </Fact>
          )}
        </Facts>
      )}
      {error && (
        <ErrorBar role="alert">
          <span>{error}</span>
          <ErrorDismiss onClick={cmsCloseError} aria-label="Dismiss error">
            ×
          </ErrorDismiss>
        </ErrorBar>
      )}
      <EditorBody>
        {mode === "studio" ? (
          <StudioForm />
        ) : (
          <MonacoLazy
            language={open.language}
            value={draft}
            onChange={cmsEditDraft}
          />
        )}
      </EditorBody>
    </Card>
  );
};
