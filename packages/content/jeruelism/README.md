# jeruelism

The first faith, the people who keep the Book of Jeruel. The lounge has a copy on its shelf, the way a motel has a
Bible in the drawer.

| where | what |
|---|---|
| `content.yaml` | the Jeruelites, who keep the book, and their one seat, the scribe |
| `documents/texts/jeruel.text.yaml` | the book's head: every book and chapter in order, and which are written, described or missing |
| `documents/texts/jeruel/<book>/<chapter>.text.yaml` | the words of a written chapter, one verse to a line |
| `content/thing/jeruel.yaml` | the paper copy on the bookshelf |
| `documents/wiki/main/` | ten pages about it |

**To write a chapter** that is only described: put its verses in
`texts/jeruel/<book>/<chapter>.text.yaml` and take its `described:` out of the head. A
run (*chapters 17 to 18*) is split in two first. Phones have it at once; a copy
already printed keeps the description it was printed with. ⭐ A number, once here,
never moves, for people quote them: `lint:texts` compares with what was shipped
last. A verse withdrawn stays as `~`.

**What a chapter tells.** `tells:` names a trope from the kit by the
word it is filed under, on the chapter and in the head's own list. It is how a
line of somebody's chronicle finds the chapter. ⛔ This pack does not need the kit:
where nobody ships one the words name nothing, and the book reads the same.

**The verses are held to what was approved.** `__tests__/jeruel.test.ts` compares
each written chapter with
[scripture-slate](../../../docs/slates/society/scripture-slate.md), and with a
digest that stands when the slate has been put away.

The pen is the Jeruelites', the organization at `/religion/jeruelism`. Its
committee writes, and hands the book on with `house appoint <who> to scribe at
/religion/jeruelism`. The committee is the group `/religion/jeruelism/groups/committee`,
empty as shipped; the lounge team holds its roll and adds its first member
(`group add`), and then the committee is given its own (`pack.yaml`).
