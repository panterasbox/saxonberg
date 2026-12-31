/** Gives her name to somebody who comes in and does not know it. */
export default class extends Brain {
  static claims = ['attention'];

  async act(who?: Person) {
    if (who && !who.knowsMe) await this.do('introduce');
  }
}
