/**
 * MessagesApp — the open standard for talking at a distance (the Exchange
 * build, aether-devices-slate § 12): the app whose verbs are `dm`, `reply`,
 * `chat`, `broadcast` and `messages`.
 *
 * Messages is on the floor of every line: free, preinstalled, and it can't
 * be uninstalled (*can this leave someone unable to talk?*). It **rides the
 * field itself** (`ridesField: true` on its row), so it never asks the
 * Exchange's works — when the works are down, every other app refuses and
 * `dm` still goes through. Its verbs are not gated by the dispatcher on reach
 * either: they ask the person's comms (`CommsMixin.sendOrHold`), which holds
 * a line that cannot go yet and sends it when a carrier shows the line again.
 *
 * `messages` reads the line's list as any reading of it does, with a carrier
 * that works: the app rides the field, the list takes a screen.
 *
 * What is the PERSON's stays on the person (`CommsMixin`): the held lines,
 * the cohorts, reception. This class only declares the verbs. Row:
 * `/platform/idea/app/messages`. No brand — Messages is no corpo's.
 */

import App from './App';
import { TemplatePaths } from '../../lib/paths';
import type { CommandContributions } from '../../api/command';

export default class MessagesApp extends App {
  static readonly TEMPLATE_PATH = TemplatePaths.messagesApp;

  /** The distance verbs, given to the person whose line runs Messages. */
  static commandContributions: CommandContributions = {
    self: [
      'platform/cmd/social/speech/dm.yaml',
      'platform/cmd/social/speech/reply.yaml',
      'platform/cmd/social/speech/broadcast.yaml',
      'platform/cmd/social/speech/messages.yaml',
      'platform/cmd/social/gathering/chat.yaml',
    ],
    peers: [],
    environment: [],
  };
}
