/**
 * CreatePost — **Create post** on a board (forums W7): the document
 * editor's full chrome — title, body with its toolbar, flair, preview as a
 * reader sees it — with the draft kept on the account as it is typed.
 *
 * ⭐ It sends `forum post <board> --title … --flair …` with the body (and
 * the picked mentions) in `fields`, exactly what the CLI's compose prompt
 * sends, and waits for THAT command's outcome: a refusal shows under the
 * editor with *Your post is kept in the composer.*, and the text stays
 * (D20). Only a post that was taken clears the draft and closes it.
 *
 * **Back** leaves the editor with the draft kept (owner, after W6).
 */

import React, { Suspense, lazy } from "react";
import type { JSONContent } from "@tiptap/core";
import { websocketClient } from "../../services/websocket";
import { parseMarkdown } from "../editor/markdown";
import { useDraft } from "../editor/useDraft";
import { keptLineFor } from "../editor/kept";
import { sendOutcomeOf, type ComposedSend } from "../editor/InlineComposer";
import { quoteWord } from "./postView";

const DocumentEditor = lazy(() => import("../editor/DocumentEditor"));

export interface CreatePostProps {
  /** The board's path — where it posts, and the draft's place. */
  board: string;
  /** The board's flairs (none: no flair field). */
  flairs: readonly string[];
  /** Back, or a post that was taken. */
  onClose: () => void;
}

/** The command a post sends, its title and flair as options (the body rides `fields`). */
export function postCommand(board: string, title: string, flair: string): string {
  return [
    `forum post ${quoteWord(board)}`,
    title.trim() !== "" ? `--title ${quoteWord(title.trim())}` : null,
    flair !== "" ? `--flair ${quoteWord(flair)}` : null,
  ]
    .filter((p): p is string => p !== null)
    .join(" ");
}

export function CreatePost({ board, flairs, onClose }: CreatePostProps): React.ReactElement | null {
  const place = `compose:forum post ${board}`;
  const draft = useDraft(place);
  const [title, setTitle] = React.useState("");
  const [flair, setFlair] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [refusal, setRefusal] = React.useState<{ line: string | null } | null>(null);
  const [initial, setInitial] = React.useState<JSONContent | null>(null);
  const markdown = React.useRef("");

  // ⭐ A kept draft opens where it was left — body, title and flair.
  React.useEffect(() => {
    if (draft.loaded === undefined || initial !== null) return;
    const kept = draft.loaded;
    markdown.current = kept?.body ?? "";
    setTitle(kept?.title ?? "");
    setFlair(kept?.flair !== undefined && flairs.includes(kept.flair) ? kept.flair : "");
    setInitial(parseMarkdown(kept?.body ?? ""));
  }, [draft.loaded, initial, flairs]);

  if (initial === null) return null;

  const send = async (composed: ComposedSend): Promise<void> => {
    if (busy || (composed.markdown === "" && (composed.title ?? "") === "")) return;
    setBusy(true);
    draft.flush();
    const picks =
      composed.picks.length > 0 ? { picks: Object.fromEntries(composed.picks.map((p) => [p.word, p.who])) } : {};
    const outcome = sendOutcomeOf(
      await websocketClient.sendCommandForOutcome(postCommand(board, composed.title ?? title, composed.flair ?? flair), {
        fields: { body: composed.markdown, ...picks },
      }),
    );
    setBusy(false);
    if (outcome === null) return; // no answer in time: the text and the draft stay
    if (outcome.refused) {
      setRefusal({ line: outcome.line });
      return;
    }
    draft.clear();
    onClose();
  };

  return (
    <Suspense fallback={null}>
      <DocumentEditor
        initial={initial}
        submitLabel="Post"
        refusal={refusal?.line ?? null}
        refused={refusal !== null}
        keptLine={keptLineFor(`forum post ${board}`)}
        busy={busy}
        onBack={() => {
          draft.flush();
          onClose();
        }}
        onSend={(c) => void send(c)}
        onChange={(_json, md) => {
          markdown.current = md;
          draft.keep(md, { title, flair });
        }}
        post={{
          title,
          flair,
          flairs,
          onFields: (t, f) => {
            setTitle(t);
            setFlair(f);
            draft.keep(markdown.current, { title: t, flair: f });
          },
        }}
      />
    </Suspense>
  );
}
