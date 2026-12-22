/**
 * AppsInstallController — `apps install <app> [--yes]` (the Exchange build):
 * installing is buying. The line quotes it (every refusal before any money
 * moves); a price due is confirmed — naming the price and the term — unless
 * `--yes`; then the line settles, licenses and installs. A free install, or
 * one whose license is already held, says *free* and asks nothing. The line
 * decides; this controller asks and says.
 */

import { AppsControllerBase, type AppsModel } from './AppsControllerBase';
import type { CommandContext } from '../../../../api/command';
import { MixinApi } from '../../../../api/mixin';
import { TemplateApi } from '../../../../api/template';
import { Refusal } from '../../../../lib/errors';
import type { InstallQuote } from '../../../../lib/augmentation/HasLine';

export default class AppsInstallController extends AppsControllerBase {
  async execute(model: AppsModel, context: CommandContext): Promise<void> {
    const line = this.lineFor(context);
    if (!line) return;
    // ⭐ The app, named first by its listing's path (paths W4): `clock`
    // while one pack lists a clock, `ice/apps/clock` or the whole path when
    // two do — a word two listings share is answered with both paths. Else
    // by the one rule (naming overhaul D-C5 rule 5): `apps install
    // Messages`; an unknown word lists what the store has.
    const typed = model.app ?? '';
    const listed = await TemplateApi.appStore().lookup(typed);
    if (listed.kind === 'tie') {
      return this.refuse(context, new Refusal('app-ambiguous', { word: typed.trim(), paths: listed.titles.join(', ') }));
    }
    let path: string | null;
    if (listed.kind === 'one') path = listed.one.path;
    else {
      const answer = await line.appNamed(typed, 'any');
      if (answer.kind === 'none') return this.refuse(context, await line.unknownApp(typed));
      path = await this.named(context, answer, 'app', typed);
    }
    if (path === null) return;
    const first = await line.quoteInstall(path);
    if (!first.ok) return this.refuse(context, first);
    let quote: InstallQuote = first;
    const name = line.nameOf(path);
    if (quote.already) return this.say(context, `${name} is already on your line.`);
    // ⭐ The price said yes to is the price paid (#191): when it moved
    // between the question and the purchase, the line buys nothing and the
    // new price is asked again.
    for (;;) {
      if (quote.due !== null && model.yes !== true) {
        const yes = await this.confirm(context, this.priceLine(name, quote));
        if (yes !== true) {
          return this.refuse(context, { ok: false, reason: 'app-declined', facts: { app: name } });
        }
      }
      const done = await line.install(path, quote.due);
      if (done.ok) {
        // Named now it runs: the app's own name (*Calendar*), not its key.
        return this.say(context, this.doneLine(done.app.getAppName(), quote));
      }
      if (done.moved === undefined) return this.refuse(context, done);
      quote = done.moved;
    }
  }

  /** *Buy Notes for 10z, yours to keep?* — the question a price due asks. */
  private priceLine(name: string, quote: InstallQuote): string {
    const price = `${quote.listing!.price}z`;
    const l = quote.listing;
    if (l?.license === 'subscription') {
      return quote.renewal
        ? `Renew ${name} for ${price}, another ${l.termDays} days?`
        : `Subscribe to ${name} for ${price} every ${l.termDays} days?`;
    }
    return `Buy ${name} for ${price}, yours to keep?`;
  }

  private doneLine(name: string, quote: InstallQuote): string {
    if (quote.due === null) return `You install ${name} — free.`;
    const price = `${quote.listing!.price}z`;
    if (quote.renewal) return `You renew ${name} for ${price}.`;
    return quote.listing?.license === 'subscription'
      ? `You subscribe to ${name} for ${price} and install it.`
      : `You buy ${name} for ${price} and install it.`;
  }

  /** Ask the actor yes or no on their own screen; `null` when nobody can be asked. */
  private async confirm(context: CommandContext, label: string): Promise<boolean | null> {
    const who = context.commandGiver;
    const interactive = MixinApi.isHasInteractive(who) ? [...who.getInteractives()][0] : undefined;
    if (!interactive) return null;
    try {
      return await interactive.promptConfirm(label, 'no');
    } catch {
      // @quiet a prompt that fails (the client went away) is a no.
      return false;
    }
  }
}
