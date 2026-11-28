# Family Finder

Helps young children learn what extended family members are called. A child
describes the relations they already know (mom, dad, sister, brother, wife,
husband, daughter, son) and the app names the rest (aunt, cousin,
brother-in-law and so on).

## Run it

The app is in English and Greek, switched with the flag buttons at the top.

Open `index.html` in a browser. There is no server, build step or dependency.
The family is saved in the browser's local storage only.

## Test it (macOS)

    ./tests/run.sh

## Layout

| File | Purpose |
| --- | --- |
| `js/kinship.js` | Relationship logic, with no screen code |
| `js/tree.js` | Family tree positions and lines, with no screen code |
| `js/i18n.js` | Wording, word order and family words for each language |
| `js/app.js` | Screen handling and drawing |
| `index.html`, `styles.css` | Page and appearance |
| `tests/` | Tests for the logic and the tree layout |

To add a relationship name, add a line to `TERMS` in `js/kinship.js`. A pattern
is a walk from one person to the other using P (parent), C (child), S (sibling)
and M (married to). For example, `PS` (parent's sibling) is aunt or uncle.

## Languages

Everything that depends on the language is in `js/i18n.js`. To add one, copy
`en` there, translate it, and add a button with `data-lang` to `index.html`.

Greek changes the ending of a name after "του" or "της" (Ιωάννα, της Ιωάννας).
This follows the common patterns only, and names in Latin letters are left as
they are.

## Assumptions

- Brothers and sisters share the same parents. Half and step siblings are not
  supported.
- Your parent's husband or wife is your other parent. They are called a
  step-parent when you have named a different mom or dad, when a child of the
  couple has a parent outside it, or when your parent has more than one husband
  or wife.
- Each name refers to one person.
- Relationships with no single word are shown as a chain, such as
  "Alex's mom's brother's son's wife".
