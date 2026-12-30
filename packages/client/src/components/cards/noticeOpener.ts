/**
 * Opening what a notice is about (the inbox build): what a click on a row of
 * the card, or on a toast, sends. A channel opens in Chat mode and a post in
 * Post mode, since a screen can show the thing itself; anything else runs the
 * command it came with.
 *
 * ⭐ Everything goes out as commands a person could type, one to a line, by the
 * one click path, so a phone's sheet names them and asks first. The status bar
 * names them only because each control previews them ({@link previewOf}) while
 * the pointer or the focus is on it.
 */

import React from "react";
import type { NoticeOpens } from "@saxonberg/types";
import { useStore } from "../../store/index";
import { useIsCompact } from "../../lib/style/useIsCompact";

type Send = (command: string) => void;

/**
 * How a control sends without the phone's sheet asking first: only for one that
 * changes nothing but which list is in front of you, where naming the command
 * and waiting would be a second tap for no decision. Absent outside the app,
 * where a control's ordinary send is used.
 */
export const SendsNow = React.createContext<Send | null>(null);

/** The commands that open `opens`, in order. */
export function commandsFor(opens: NoticeOpens, compact: boolean): string[] {
  if (opens.channel !== undefined) {
    // The phone's chat is its one terminal, turned to the channel.
    return ["cockpit mode chat", ...(compact ? [`cockpit terminal #${opens.channel}`] : [])];
  }
  if (opens.post !== undefined) return ["cockpit mode post"];
  return [opens.runs];
}

/** How the status bar shows several commands sent by one click. */
export function previewOf(commands: readonly string[]): string {
  return commands.join(" · ");
}

export interface NoticeOpener {
  /** What a click would send, `first` before it. */
  commands: (opens: NoticeOpens | undefined, first?: string) => string[];
  open: (opens: NoticeOpens | undefined, first?: string) => void;
}

export function useNoticeOpener(send: Send): NoticeOpener {
  const compact = useIsCompact();
  const setChatView = useStore((s) => s.setChatView);
  const setPostView = useStore((s) => s.setPostView);
  return React.useMemo(() => {
    const commands: NoticeOpener["commands"] = (opens, first) => [
      ...(first !== undefined ? [first] : []),
      ...(opens !== undefined ? commandsFor(opens, compact) : []),
    ];
    return {
      commands,
      open: (opens, first) => {
        if (opens?.channel !== undefined) setChatView({ place: { kind: "channel", path: opens.channel }, browsing: false });
        else if (opens?.post !== undefined) setPostView({ thread: opens.post, creating: false, browsing: false });
        const lines = commands(opens, first);
        if (lines.length > 0) send(lines.join("\n"));
      },
    };
  }, [compact, send, setChatView, setPostView]);
}
