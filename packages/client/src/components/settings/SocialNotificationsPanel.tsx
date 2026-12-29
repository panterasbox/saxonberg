/**
 * SocialNotificationsPanel — the "Social / Notifications" settings card, a
 * thin front over the `notify` verb (social-graph Wave 3; the inbox build).
 * Opened from the account menu and the notifications card's gear. It holds the
 * five groups `notify` prints: people, the game, your apps, your feeds and your
 * log. The people group renders the viewer's effective ordered rule list (top =
 * highest precedence) as rows, each with a color swatch row, a
 * name-rendering control, a boost toggle, and connect / disconnect /
 * message surface controls, plus an "add group" input and a global
 * `social.verbosity` control.
 *
 * The card is a **read-only cache + command issuer**: it reads the
 * server-pushed `clientState['social.rules']` projection reactively and
 * NEVER writes the rule store directly. Every control follows the global
 * "buttons preview their command" contract — hovering previews the
 * equivalent `notify …` in the command bar (`onCommandPreview`), and
 * committing issues it down the same path the command bar uses
 * (`onCommandClick`). The server re-pushes a fresh projection after each
 * mutation, so the list reconciles itself; the store stays the single
 * source of truth.
 *
 * Reorder is up/down buttons (drag is fiddly in this stack and adds a dep;
 * order = precedence either way): "up" issues `notify move <ref> --above
 * <prev>`, "down" issues `notify move <ref> --below <next>`.
 */

import React, { useEffect } from "react";
import styled from "styled-components";
import { useStore } from "../../store/index";
import { tokens } from "../ui";
import type { LogLevel, ReachSetting, SocialRuleProjection, SocialRulesState } from "@saxonberg/types";

const NAME_RENDERINGS = [
  "name",
  "feature-string",
  "count-only",
  "hidden",
] as const;
const CONNECT_SURFACES = ["show", "silent"] as const;
const MESSAGE_SURFACES = ["full", "summary", "silent"] as const;
const PALETTE_TOKENS = [
  "amber",
  "teal",
  "rose",
  "slate",
  "violet",
  "emerald",
  "sky",
  "neutral",
] as const;
const REACH_LEVELS = ["toast", "line", "quiet"] as const;
const LOG_LEVELS: readonly LogLevel[] = ["trace", "debug", "info", "warn", "error", "fatal"];
const VERBOSITY = ["minimal", "standard", "verbose"] as const;

export interface SocialNotificationsPanelProps {
  onClose: () => void;
  /** Silent command issue (used to request the projection on mount). */
  onSendCommand: (text: string) => void;
  /** Hover-preview a command in the command bar (`null` clears). */
  onCommandPreview: (command: string | null) => void;
  /** Commit a command (preview-flash + send) — the command-bar path. */
  onCommandClick: (command: string) => void;
}

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  background: ${tokens.color.scrim};
  display: flex;
  align-items: flex-start;
  justify-content: center;
  z-index: 60;
  padding: ${tokens.space.xl};
  overflow: auto;
`;

const Panel = styled.div`
  width: min(48rem, 100%);
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.md};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fg};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${tokens.space.md} ${tokens.space.lg};
  border-bottom: 1px solid ${tokens.color.borderMuted};
`;

const Title = styled.h2`
  margin: 0;
  font-size: ${tokens.font.title};
  font-weight: 600;
`;

const Close = styled.button`
  background: none;
  border: none;
  color: ${tokens.color.fgMuted};
  font-size: ${tokens.font.body};
  cursor: pointer;
  padding: 0 ${tokens.space.sm};
  &:hover {
    color: ${tokens.color.fg};
  }
`;

const Body = styled.div`
  padding: ${tokens.space.md} ${tokens.space.lg};
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.md};
`;

/** A rule about people, folded to its name until it is being changed. */
const Rule = styled.details`
  padding: ${tokens.space.md};
  border: 1px solid ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.md};
  background: ${tokens.color.surfaceAlt};
  summary {
    cursor: pointer;
  }
  summary > * + * {
    margin-left: ${tokens.space.md};
  }
  & > * + * {
    margin-top: ${tokens.space.sm};
  }
`;

/** One of the five groups `notify` lists. */
const Group = styled.h3`
  margin: ${tokens.space.md} 0 ${tokens.space.xs};
  font-size: ${tokens.font.title};
  font-weight: 600;
`;

const Reach = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${tokens.space.xs} ${tokens.space.lg};
  min-height: 2.25rem;
  padding: ${tokens.space.xs} 0;
  border-top: 1px solid ${tokens.color.borderMuted};
`;

const ReachName = styled.span`
  flex: 0 0 9rem;
`;

const Choices = styled.span`
  display: inline-flex;
  flex-wrap: wrap;
  gap: ${tokens.space.xs};
`;

const Forward = styled.span`
  display: inline-flex;
  align-items: center;
  gap: ${tokens.space.md};
  margin-left: auto;
  color: ${tokens.color.fgMuted};
`;

const RowHead = styled.div`
  display: flex;
  align-items: center;
  gap: ${tokens.space.md};
`;

const RuleLabel = styled.span`
  font-weight: 600;
`;

const RefSub = styled.span`
  color: ${tokens.color.fgMuted};
  font-size: ${tokens.font.micro};
`;

const ReservedTag = styled.span`
  color: ${tokens.color.fgMuted};
  font-size: ${tokens.font.micro};
  font-style: italic;
`;

const Spacer = styled.span`
  flex: 1;
`;

const Field = styled.div`
  display: flex;
  align-items: center;
  gap: ${tokens.space.sm};
  flex-wrap: wrap;
`;

const FieldLabel = styled.span`
  color: ${tokens.color.fgMuted};
  min-width: 5.5rem;
`;

const Btn = styled.button<{ $active?: boolean }>`
  background: ${(p) =>
    p.$active ? tokens.color.actionBgHover : "transparent"};
  border: 1px solid
    ${(p) => (p.$active ? tokens.color.borderEmphasis : tokens.color.borderMuted)};
  border-radius: ${tokens.radius.sm};
  color: ${tokens.color.fg};
  font-family: inherit;
  font-size: ${tokens.font.micro};
  padding: ${tokens.space.xs} ${tokens.space.sm};
  cursor: pointer;
  @media (pointer: coarse) {
    min-height: 44px;
    min-width: 44px;
  }
  &:hover {
    background: ${tokens.color.actionBgHover};
  }
`;

const Swatch = styled.button<{ $color: string; $active?: boolean }>`
  width: 1.1rem;
  height: 1.1rem;
  border-radius: 50%;
  background: ${(p) => p.$color};
  border: 2px solid
    ${(p) => (p.$active ? tokens.color.fg : "transparent")};
  cursor: pointer;
  padding: 0;
`;

const AddBlock = styled.div`
  display: flex;
  align-items: center;
  gap: ${tokens.space.sm};
  padding-top: ${tokens.space.sm};
  border-top: 1px solid ${tokens.color.borderMuted};
`;

const AddInput = styled.input`
  flex: 1;
  background: ${tokens.color.surfaceMuted};
  border: 1px solid ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  color: ${tokens.color.fg};
  font-family: inherit;
  font-size: ${tokens.font.small};
  padding: ${tokens.space.xs} ${tokens.space.sm};
`;

const Global = styled.div`
  display: flex;
  align-items: center;
  gap: ${tokens.space.sm};
  padding-top: ${tokens.space.sm};
  border-top: 1px solid ${tokens.color.borderMuted};
  flex-wrap: wrap;
`;

const FormatHint = styled.span`
  flex-basis: 100%;
  color: ${tokens.color.fgMuted};
  font-size: ${tokens.font.small};
`;

function paletteColor(token: string): string {
  return tokens.palette[token] ?? tokens.palette.neutral!;
}

export const SocialNotificationsPanel: React.FC<
  SocialNotificationsPanelProps
> = ({ onClose, onSendCommand, onCommandPreview, onCommandClick }) => {
  const state = useStore(
    (s) => s.clientState["social.rules"] as SocialRulesState | undefined,
  );
  const rules: SocialRuleProjection[] = state?.rules ?? [];
  const [addRef, setAddRef] = React.useState("");
  // Presence-line format: a local draft over the pushed value. `null` =
  // "follow the server" (after a save, the fresh push re-syncs); once the
  // user types, the draft holds until they save or reset.
  const [formatDraft, setFormatDraft] = React.useState<string | null>(null);
  const presenceFormat = formatDraft ?? state?.presenceFormat ?? "";
  // Quote the value so a Liquid `{{ … }}` template survives the command
  // tokenizer; `settings set` strips the wrapping quotes on store.
  const presenceFormatCommand = `settings set social.presenceFormat "${presenceFormat.replace(/"/g, '\\"')}"`;

  // Ask for the current projection at every open: the server pushes
  // `social.rules` on any `notify` invocation, and a bare `notify` is the
  // read. What reaches you moves with no `notify` typed (an app installed, a
  // feed joined), so the last one held may be old.
  useEffect(() => {
    onSendCommand("notify");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A button wired to the global "preview on hover, issue on commit"
  // contract. `data-testid` is the command itself — unique + assertable.
  const cmdButton = (
    command: string,
    label: string,
    active: boolean,
    key?: string,
  ): React.ReactElement => (
    <Btn
      key={key ?? command}
      $active={active}
      data-testid={command}
      onMouseEnter={() => onCommandPreview(command)}
      onMouseLeave={() => onCommandPreview(null)}
      onClick={() => onCommandClick(command)}
    >
      {label}
    </Btn>
  );

  const optionRow = (
    rule: SocialRuleProjection,
    fieldLabel: string,
    flag: string,
    options: readonly string[],
    current: string,
  ): React.ReactElement => (
    <Field>
      <FieldLabel>{fieldLabel}</FieldLabel>
      {options.map((opt) =>
        cmdButton(
          `notify set ${rule.subject} --${flag} ${opt}`,
          opt,
          current === opt,
          `${flag}-${opt}`,
        ),
      )}
    </Field>
  );

  /** One of the groups that are no people: a row for each thing, how it reaches you, and whether your inbox gets it too. */
  // A word two things share is refused, so either one's control says its path.
  const all = [...(state?.reach?.game ?? []), ...(state?.reach?.apps ?? []), ...(state?.reach?.feeds ?? [])];
  const wordFor = (t: ReachSetting): string => (all.filter((o) => o.name === t.name).length > 1 ? t.path : t.name);
  const reachGroup = (name: string, things: readonly ReachSetting[] | undefined, forwards = false): React.ReactElement | null =>
    things === undefined || things.length === 0 ? null : (
      <section data-testid={`reach-${name}`}>
        <Group>{name}</Group>
        {things.map((t) => (
          <Reach key={t.path} data-testid={`reach-row-${t.name}`}>
            <ReachName>{t.name}</ReachName>
            {t.always === true ? (
              <RefSub>{t.level} (always)</RefSub>
            ) : (
              <Choices role="group" aria-label={t.name}>
                {REACH_LEVELS.map((l) => cmdButton(`notify level ${wordFor(t)} ${l}`, l, t.level === l))}
              </Choices>
            )}
            {forwards ? (
              <Forward>
                also to your inbox
                <Choices role="group" aria-label={`${t.name}, also to your inbox`}>
                  {cmdButton(`notify forward ${wordFor(t)} on`, "on", t.forwarded === true)}
                  {cmdButton(`notify forward ${wordFor(t)} off`, "off", t.forwarded !== true)}
                </Choices>
              </Forward>
            ) : null}
          </Reach>
        ))}
      </section>
    );

  const submitAdd = (): void => {
    const ref = addRef.trim();
    if (!ref) return;
    // Any field option materializes the rule with defaults; `--render
    // name` is the custom default, so this is a default-preserving create.
    onCommandClick(`notify set ${ref} --render name`);
    setAddRef("");
  };

  return (
    <Backdrop
      data-testid="social-card"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Panel>
        <Header>
          <Title>Social / Notifications</Title>
          <Close aria-label="Close" onClick={onClose}>
            ×
          </Close>
        </Header>
        <Body>
          <Group>People</Group>
          {rules.length === 0 && <RefSub>Loading rules…</RefSub>}
          {rules.map((rule, i) => (
            <Rule data-testid={`rule-${rule.groupRef}`} key={rule.groupRef}>
              <summary>
                <RuleLabel>{rule.label}</RuleLabel>
                {rule.label !== rule.subject && <RefSub>{rule.subject}</RefSub>}
                {rule.reserved && <ReservedTag>(default)</ReservedTag>}
              </summary>
              <RowHead>
                {cmdButton(
                  `notify move ${rule.subject} --above ${rules[i - 1]?.subject ?? ""}`,
                  "▲",
                  false,
                  `up-${rule.groupRef}`,
                )}
                {cmdButton(
                  `notify move ${rule.subject} --below ${rules[i + 1]?.subject ?? ""}`,
                  "▼",
                  false,
                  `down-${rule.groupRef}`,
                )}
                <Spacer />
                {cmdButton(
                  `notify remove ${rule.subject}`,
                  "remove",
                  false,
                  `remove-${rule.groupRef}`,
                )}
              </RowHead>

              <Field>
                <FieldLabel>color</FieldLabel>
                {PALETTE_TOKENS.map((tok) => (
                  <Swatch
                    key={tok}
                    $color={paletteColor(tok)}
                    $active={rule.color === tok}
                    data-testid={`notify set ${rule.subject} --color ${tok}`}
                    aria-label={`color ${tok}`}
                    onMouseEnter={() =>
                      onCommandPreview(`notify set ${rule.subject} --color ${tok}`)
                    }
                    onMouseLeave={() => onCommandPreview(null)}
                    onClick={() =>
                      onCommandClick(`notify set ${rule.subject} --color ${tok}`)
                    }
                  />
                ))}
              </Field>

              {optionRow(
                rule,
                "render",
                "render",
                NAME_RENDERINGS,
                rule.nameRendering,
              )}

              <Field>
                <FieldLabel>boost</FieldLabel>
                {cmdButton(
                  `notify set ${rule.subject} --boost`,
                  "on",
                  rule.boostInDense,
                  `boost-on`,
                )}
                {cmdButton(
                  `notify set ${rule.subject} --no-boost`,
                  "off",
                  !rule.boostInDense,
                  `boost-off`,
                )}
              </Field>

              {optionRow(
                rule,
                "connect",
                "login",
                CONNECT_SURFACES,
                rule.onConnect,
              )}
              {optionRow(
                rule,
                "disconnect",
                "disconnect",
                CONNECT_SURFACES,
                rule.onDisconnect,
              )}
              {optionRow(
                rule,
                "message",
                "message",
                MESSAGE_SURFACES,
                rule.onMessage,
              )}
            </Rule>
          ))}

          <AddBlock>
            <FieldLabel>add group</FieldLabel>
            <AddInput
              data-testid="social-add-input"
              placeholder="~friends, ~bookclub, …"
              value={addRef}
              onChange={(e) => setAddRef(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitAdd();
              }}
            />
            <Btn
              data-testid="social-add-button"
              onMouseEnter={() =>
                addRef.trim() &&
                onCommandPreview(`notify set ${addRef.trim()} --render name`)
              }
              onMouseLeave={() => onCommandPreview(null)}
              onClick={submitAdd}
            >
              add
            </Btn>
          </AddBlock>

          <Global>
            <FieldLabel>presence line</FieldLabel>
            <AddInput
              data-testid="presence-format-input"
              placeholder="{{ who }} has {{ action }}…"
              value={presenceFormat}
              onChange={(e) => setFormatDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  onCommandClick(presenceFormatCommand);
                  setFormatDraft(null);
                }
              }}
            />
            <Btn
              data-testid="presence-format-save"
              onMouseEnter={() => onCommandPreview(presenceFormatCommand)}
              onMouseLeave={() => onCommandPreview(null)}
              onClick={() => {
                onCommandClick(presenceFormatCommand);
                setFormatDraft(null);
              }}
            >
              save
            </Btn>
            <Btn
              data-testid="presence-format-reset"
              onMouseEnter={() =>
                onCommandPreview("settings unset social.presenceFormat")
              }
              onMouseLeave={() => onCommandPreview(null)}
              onClick={() => {
                onCommandClick("settings unset social.presenceFormat");
                setFormatDraft(null);
              }}
            >
              reset
            </Btn>
            <FormatHint>
              Variables: {"{{ who }}"} · {"{{ action }}"} · {"{{ country }}"} ·{" "}
              {"{{ category }}"} · {"{{ event }}"}
            </FormatHint>
          </Global>

          <Global>
            <FieldLabel>verbosity</FieldLabel>
            {VERBOSITY.map((v) =>
              cmdButton(
                `settings set social.verbosity ${v}`,
                v,
                false,
                `verbosity-${v}`,
              ),
            )}
          </Global>

          {reachGroup("Game", state?.reach?.game)}
          {reachGroup("Apps", state?.reach?.apps, true)}
          {reachGroup("Feeds", state?.reach?.feeds, true)}
          {state?.reach?.log ? (
            <section data-testid="reach-Log">
              <Group>Log</Group>
              <Reach>
                <ReachName>{state.reach.log} and above</ReachName>
                <Choices role="group" aria-label="log">
                  {LOG_LEVELS.map((l) => cmdButton(`notify level log ${l}`, l, state.reach.log === l))}
                </Choices>
              </Reach>
            </section>
          ) : null}
        </Body>
      </Panel>
    </Backdrop>
  );
};
