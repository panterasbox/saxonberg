/**
 * SoulMixin tests — rendering + in-room dispatch.
 *
 * Covers:
 *   - renderEmote returns per-audience bodies with correct actor/target
 *     pronouns and verb agreement.
 *   - emote() composes the ROOM scene at act.emote with NO modality —
 *     the room carries emotes (aether-devices D7); a target elsewhere
 *     gets a second, emotive-esp scene only from a tuned actor.
 *   - emoteFree() free-form prose.
 *   - Containable-wins routing (peers when containable, contents when
 *     pure-container).
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { ContainableMixin } from '../../spatial/Containable';
import { SensorMixin } from '../../message/Sensor';
import { VocalMixin } from '../../message/Vocal';
import { SoulMixin } from '../Soul';
import { NamedMixin } from '../../description/Named';
import { CommandGiverMixin } from '../../command/CommandGiver';
import Place from '../../stuff/Place';
import { ContainmentApi } from '../../../api/containment';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';
import type { MessageFrame } from '@saxonberg/types';
import { Idea } from '../../stuff/Idea';
import { Emote } from '../Emote';
import { AetherMixin } from '../../message/Aether';
import { OrganismMixin } from '../../species/Organism';
import Species from '../../species/Species';

class CharacterStuff extends SoulMixin(
  VocalMixin(
    CommandGiverMixin(
      SensorMixin(ContainableMixin(NamedMixin(Idea))),
    ),
  ),
) {
  public received: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

class Listener extends SensorMixin(ContainableMixin(NamedMixin(Idea))) {
  public received: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

/**
 * A tuned actor: composes the gated AetherMixin; its species confers it.
 * ⭐ A real species, cited by path (species W1: the conferral leg narrows
 * the actor by `MixinApi.isOrganism` and reads the species base — a
 * structural `getSpecies()` double no longer counts).
 */
class TunedCharacter extends OrganismMixin(AetherMixin(CharacterStuff)) {}
let tunedSeq = 0;
function tuned(): TunedCharacter {
  const path = `/nature/idea/species/_test/soul-tuned-${(tunedSeq += 1)}`;
  makeStuffAtPath(() => {
    const s = new Species();
    s.setInnateMixins(['AetherMixin']);
    return s;
  }, path);
  const actor = makeStuff(() => new TunedCharacter());
  actor._speciesPath = path;
  return actor;
}

function waveEmote(): Emote {
  const e = new Emote();
  e.verb = 'wave';
  e.emoji = '👋';
  e.tags = ['greeting'];
  e.grammar = {
    slots: { target: { kind: 'stuff', optional: true } },
    template: '{{ actor }} wave{{ s }}{% if target %} at {{ target }}{% endif %}.',
  };
  return e;
}

describe('SoulMixin.renderEmote', () => {
  it('produces self/peer triples without a target', () => {
    const alice = makeStuff(() => new CharacterStuff());
    alice.setName('Alice');
    const bodies = alice.renderEmote(waveEmote());
    expect(bodies.self.toString()).toBe('You wave.');
    // ⚠ `<thing>`, not `<player>`, and that is the fixture talking:
    // these doubles are bare `Idea`s composing no `Organism`, so
    // `Mml.actor` resolves them honestly rather than promoting them to
    // people. A live Avatar composes both and renders `<player>` — see
    // `recognition.kindOf.test.ts`, which is where that contract is
    // pinned.
    expect(bodies.peer.toString()).toMatch(/^<thing[^>]*>Alice<\/thing> waves\.$/);
    expect(bodies.target).toBeUndefined();
  });

  it('produces self/peer/target triples with a target', () => {
    const alice = makeStuff(() => new CharacterStuff());
    alice.setName('Alice');
    const iffy = makeStuff(() => new Listener());
    iffy.setName('Iffy');
    const bodies = alice.renderEmote(waveEmote(), { target: iffy });
    expect(bodies.self.toString()).toMatch(/^You wave at <thing[^>]*>Iffy<\/thing>\.$/);
    expect(bodies.peer.toString()).toMatch(/^<thing[^>]*>Alice<\/thing> waves at <thing[^>]*>Iffy<\/thing>\.$/);
    expect(bodies.target!.toString()).toMatch(/^<thing[^>]*>Alice<\/thing> waves at you\.$/);
  });
});

describe('SoulMixin.emote', () => {
  it('composes the room scene at act.emote with no modality', () => {
    const room = makeStuff(() => new Place());
    const alice = makeStuff(() => new CharacterStuff());
    alice.setName('Alice');
    ContainmentApi.move(alice, room);
    const bob = makeStuff(() => new Listener());
    ContainmentApi.move(bob, room);

    alice.emote(waveEmote());

    expect(alice.received).toHaveLength(1);
    expect(bob.received).toHaveLength(1);
    for (const f of [alice.received[0]!, bob.received[0]!]) {
      expect(f.topic).toBe('act.emote');
      expect(f.meta.modality).toBeUndefined();
    }
    expect(alice.received[0]!.payload).toMatchObject({
      verb: 'wave',
      emoji: '👋',
      tags: ['greeting'],
    });
  });

  it('emits a target frame when a target is supplied', () => {
    const room = makeStuff(() => new Place());
    const alice = makeStuff(() => new CharacterStuff());
    alice.setName('Alice');
    ContainmentApi.move(alice, room);
    const iffy = makeStuff(() => new Listener());
    iffy.setName('Iffy');
    ContainmentApi.move(iffy, room);

    alice.emote(waveEmote(), { target: iffy });

    expect(iffy.received).toHaveLength(1);
    expect(iffy.received[0]!.body).toMatch(/waves at you/);
    expect(iffy.received[0]!.meta.modality).toBeUndefined();
  });

  it('reaches a target elsewhere with an emotive-esp frame when tuned', () => {
    const room = makeStuff(() => new Place());
    const elsewhere = makeStuff(() => new Place());
    const alice = tuned();
    alice.setName('Alice');
    ContainmentApi.move(alice, room);
    const bob = makeStuff(() => new Listener());
    ContainmentApi.move(bob, room);
    const iffy = makeStuff(() => new Listener());
    iffy.setName('Iffy');
    ContainmentApi.move(iffy, elsewhere);

    alice.emote(waveEmote(), { target: iffy });

    // The room sees it, unstamped…
    expect(bob.received).toHaveLength(1);
    expect(bob.received[0]!.meta.modality).toBeUndefined();
    // …and the far target gets one frame over the aether.
    expect(iffy.received).toHaveLength(1);
    expect(iffy.received[0]!.meta.modality).toBe('emotive-esp');
    expect(iffy.received[0]!.body).toMatch(/waves at you/);
  });

  it('sends nothing past the room from an untuned actor (an NPC skips)', () => {
    const room = makeStuff(() => new Place());
    const elsewhere = makeStuff(() => new Place());
    const alice = makeStuff(() => new CharacterStuff());
    alice.setName('Alice');
    ContainmentApi.move(alice, room);
    const iffy = makeStuff(() => new Listener());
    ContainmentApi.move(iffy, elsewhere);

    alice.emote(waveEmote(), { target: iffy });

    expect(alice.received).toHaveLength(1); // the room scene, to self
    expect(iffy.received).toHaveLength(0);
  });
});

describe('SoulMixin.emoteFree', () => {
  it('emits free-form prose with actor name', () => {
    const room = makeStuff(() => new Place());
    const alice = makeStuff(() => new CharacterStuff());
    alice.setName('Alice');
    ContainmentApi.move(alice, room);
    const bob = makeStuff(() => new Listener());
    ContainmentApi.move(bob, room);

    alice.emoteFree('shuffles a deck of cards');

    expect(alice.received[0]!.body).toBe('You shuffles a deck of cards.');
    expect(bob.received[0]!.body).toMatch(/<thing[^>]*>Alice<\/thing> shuffles a deck of cards\./);
  });

  // ⭐ The stop the author already wrote is not doubled. Every one of
  // the 68 authored `free` emote values in shipped content ends in a
  // period — that IS the convention — so an unconditional append gave
  // every single one a double stop. A live drive read it off the wall
  // of Dave's Bar: "Dave winks knowingly at no one in particular.."
  it('does not double a stop the text already ends with', () => {
    const room = makeStuff(() => new Place());
    const alice = makeStuff(() => new CharacterStuff());
    alice.setName('Alice');
    ContainmentApi.move(alice, room);
    const bob = makeStuff(() => new Listener());
    ContainmentApi.move(bob, room);

    alice.emoteFree('winks knowingly at no one in particular.');
    expect(alice.received[0]!.body).toBe(
      'You winks knowingly at no one in particular.',
    );
    expect(bob.received[0]!.body).not.toContain('..');

    // …and the other terminal marks, including a closing quote after
    // one (the body is entity-escaped, so assert on the stop, not the
    // literal glyphs).
    for (const [i, text] of [
      'throws up their hands!',
      'raises an eyebrow?',
      'trails off…',
      'mutters "fine."',
    ].entries()) {
      alice.emoteFree(text);
      const body = alice.received[i + 1]!.body;
      expect(body).not.toMatch(/[.!?…]\.$/);
      expect(body.startsWith('You ')).toBe(true);
    }
  });

  it('still adds a stop when the author left it off', () => {
    const room = makeStuff(() => new Place());
    const alice = makeStuff(() => new CharacterStuff());
    alice.setName('Alice');
    ContainmentApi.move(alice, room);
    alice.emoteFree('shuffles a deck of cards');
    expect(alice.received[0]!.body).toBe('You shuffles a deck of cards.');
  });

  it('resolves `@mention` syntax inside the body to <mention> tags', () => {
    const room = makeStuff(() => new Place());
    const alice = makeStuff(() => new CharacterStuff());
    alice.setName('Alice');
    ContainmentApi.move(alice, room);
    const iffy = makeStuff(() => new Listener());
    iffy.setName('Iffy');
    ContainmentApi.move(iffy, room);

    alice.emoteFree('waves at @iffy');

    // Iffy is in the room as a peer — gets the same body as other
    // peers. Her cockpit substitutes "you" for the mention; the
    // server-side body keeps the structural mention tag with her
    // stuff-id.
    expect(iffy.received).toHaveLength(1);
    expect(iffy.received[0]!.body).toMatch(
      new RegExp(`<mention stuff-id="${iffy.stuffId}">@iffy<\\/mention>`),
    );
  });
});
