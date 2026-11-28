/*
 * Family relationship logic. No DOM code lives here, so it can be tested alone.
 *
 * A family is plain data:
 *   { people: [{ id, name, gender: 'f' | 'm' }],
 *     facts: [{ who, relation, of }] }   // "who is of's relation"
 *
 * Everything is reduced to four kinds of link:
 *   P = parent, C = child, S = sibling, M = married to
 */
(function (global) {
  'use strict';

  const RELATIONS = {
    mom:      { link: 'P', gender: 'f' },
    dad:      { link: 'P', gender: 'm' },
    sister:   { link: 'S', gender: 'f' },
    brother:  { link: 'S', gender: 'm' },
    wife:     { link: 'M', gender: 'f' },
    husband:  { link: 'M', gender: 'm' },
    daughter: { link: 'C', gender: 'f' },
    son:      { link: 'C', gender: 'm' },
  };

  const SIMPLE_NAMES = {
    P: { f: 'mom', m: 'dad' },
    C: { f: 'daughter', m: 'son' },
    S: { f: 'sister', m: 'brother' },
    M: { f: 'wife', m: 'husband' },
  };

  /*
   * Checked from top to bottom; the first match wins, so closer relationships
   * come first. Each pattern is a walk from one person to the other.
   * A relationship and its opposite (aunt / niece) sit next to each other so
   * that both directions are always described consistently.
   */
  const TERMS = [
    { names: SIMPLE_NAMES.M, patterns: ['M'] },
    { names: SIMPLE_NAMES.P, patterns: ['P'] },
    { names: SIMPLE_NAMES.C, patterns: ['C'] },
    { names: SIMPLE_NAMES.S, patterns: ['S'] },

    { names: { f: 'grandma', m: 'grandpa' }, patterns: ['PP'] },
    { names: { f: 'granddaughter', m: 'grandson' }, patterns: ['CC'] },
    { names: { f: 'aunt', m: 'uncle' }, patterns: ['PS'] },
    { names: { f: 'niece', m: 'nephew' }, patterns: ['SC'] },
    { names: { f: 'cousin', m: 'cousin' }, patterns: ['PSC'] },

    { names: { f: 'great-grandma', m: 'great-grandpa' }, patterns: ['PPP'] },
    { names: { f: 'great-granddaughter', m: 'great-grandson' }, patterns: ['CCC'] },
    { names: { f: 'great-aunt', m: 'great-uncle' }, patterns: ['PPS'] },
    { names: { f: 'great-niece', m: 'great-nephew' }, patterns: ['SCC'] },

    { names: { f: 'mother-in-law', m: 'father-in-law' }, patterns: ['MP'] },
    { names: { f: 'daughter-in-law', m: 'son-in-law' }, patterns: ['CM'] },
    { names: { f: 'sister-in-law', m: 'brother-in-law' }, patterns: ['MS', 'SM'] },

    // Related through a marriage.
    { names: { f: 'aunt', m: 'uncle' }, patterns: ['PSM'] },
    { names: { f: 'niece', m: 'nephew' }, patterns: ['MSC'] },
    { names: { f: 'great-aunt', m: 'great-uncle' }, patterns: ['PPSM'] },
    { names: { f: 'great-niece', m: 'great-nephew' }, patterns: ['MSCC'] },

    { names: { f: 'step-mom', m: 'step-dad' }, patterns: ['PM'] },
    { names: { f: 'step-daughter', m: 'step-son' }, patterns: ['MC'] },
    { names: { f: 'sister-in-law', m: 'brother-in-law' }, patterns: ['MSM'] },
  ];

  const emptyFamily = () => ({ people: [], facts: [] });

  /* Words that stand for "me", which the app cannot turn into a person. */
  const NOT_NAMES = ['i', 'me', 'my', 'myself', 'εγω', 'εμενα', 'μου'];
  const isNotName = (name) => NOT_NAMES.includes(fold(name));

  function cleanName(name) {
    return String(name || '').trim().replace(/\s+/g, ' ');
  }

  /* A name without capitals or accents, so "ΙΩΑΝΝΑ" matches "Ιωάννα". */
  function fold(name) {
    return cleanName(name)
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/ς/g, 'σ');
  }

  function findPerson(family, id) {
    return family.people.find((p) => p.id === id);
  }

  function findByName(family, name) {
    const wanted = fold(name);
    return family.people.find((p) => fold(p.name) === wanted);
  }

  /*
   * Links from the facts plus any extra [child, parent] pairs. Brothers and
   * sisters share parents, and children of one parent are brothers and sisters.
   * (Half and step siblings are not modelled.)
   */
  function linkUp(family, extraParents) {
    const links = new Map();
    family.people.forEach((p) => {
      links.set(p.id, { P: new Set(), C: new Set(), S: new Set(), M: new Set() });
    });

    // Sibling groups, kept as a union-find.
    const group = new Map(family.people.map((p) => [p.id, p.id]));
    const root = (id) => (group.get(id) === id ? id : root(group.get(id)));
    const join = (a, b) => {
      const ra = root(a);
      const rb = root(b);
      if (ra === rb) return false;
      group.set(rb, ra);
      return true;
    };

    const parents = new Map(family.people.map((p) => [p.id, new Set()]));

    family.facts.forEach(({ who, relation, of }) => {
      const { link } = RELATIONS[relation];
      if (link === 'P') parents.get(of).add(who);
      if (link === 'C') parents.get(who).add(of);
      if (link === 'S') join(who, of);
      if (link === 'M') {
        links.get(who).M.add(of);
        links.get(of).M.add(who);
      }
    });

    extraParents.forEach(([child, parent]) => parents.get(child).add(parent));

    let changed = true;
    while (changed) {
      changed = false;

      const firstChild = new Map();
      parents.forEach((set, child) => {
        set.forEach((parent) => {
          if (!firstChild.has(parent)) firstChild.set(parent, child);
          else if (join(firstChild.get(parent), child)) changed = true;
        });
      });

      const shared = new Map();
      parents.forEach((set, child) => {
        const key = root(child);
        if (!shared.has(key)) shared.set(key, new Set());
        set.forEach((parent) => shared.get(key).add(parent));
      });
      parents.forEach((set, child) => {
        shared.get(root(child)).forEach((parent) => {
          if (!set.has(parent)) {
            set.add(parent);
            changed = true;
          }
        });
      });
    }

    parents.forEach((set, child) => {
      set.forEach((parent) => {
        links.get(child).P.add(parent);
        links.get(parent).C.add(child);
      });
    });
    family.people.forEach((a) => {
      family.people.forEach((b) => {
        if (a.id !== b.id && root(a.id) === root(b.id)) links.get(a.id).S.add(b.id);
      });
    });

    return links;
  }

  /*
   * Everything known about the family. On top of the facts, a married couple are
   * taken to be the mom or dad of each other's children, so "my dad's wife" is
   * my mom. This guess is skipped when it may not hold: either of them has more
   * than one husband or wife, one of the children has a parent outside the
   * couple, or it would contradict something else.
   */
  function buildGraph(family) {
    let guesses = [];
    let links = linkUp(family, guesses);

    family.people.forEach(({ id }) => {
      if (links.get(id).M.size !== 1) return;
      const [spouse] = links.get(id).M;
      if (links.get(spouse).M.size !== 1) return;

      const couple = [id, spouse];
      const children = [...new Set(couple.flatMap((p) => [...links.get(p).C]))];
      const outsider = children.some(
        (child) => [...links.get(child).P].some((p) => !couple.includes(p))
      );
      if (outsider) return;

      const missing = children.flatMap((child) =>
        couple.filter((p) => !links.get(child).P.has(p)).map((p) => [child, p])
      );
      if (!missing.length) return;
      const attempt = linkUp(family, [...guesses, ...missing]);
      if (!problemIn(attempt)) {
        guesses = [...guesses, ...missing];
        links = attempt;
      }
    });

    return links;
  }

  /* Returns an error code if the links cannot all be true, otherwise null. */
  function problemIn(links) {
    const isOwnAncestor = (start) => {
      const seen = new Set();
      const queue = [...links.get(start).P];
      while (queue.length) {
        const id = queue.pop();
        if (id === start) return true;
        if (seen.has(id)) continue;
        seen.add(id);
        queue.push(...links.get(id).P);
      }
      return false;
    };

    for (const id of links.keys()) {
      if (isOwnAncestor(id)) return 'conflict';
    }
    for (const mine of links.values()) {
      if (mine.P.size > 2) return 'too-many-parents';
      const direct = [...mine.P, ...mine.C, ...mine.S, ...mine.M];
      if (direct.length !== new Set(direct).size) return 'conflict';
    }
    return null;
  }

  const findProblem = (family) => problemIn(buildGraph(family));

  function newPerson(family, name, gender) {
    const highest = Math.max(0, ...family.people.map((p) => Number(p.id.slice(1))));
    return { id: 'p' + (highest + 1), name, gender };
  }

  /*
   * Adds "who is of's relation". `who` is a name (new or already known) and
   * `of` is the id of a known person. The given family is never modified.
   * Returns { family } on success or { error, person? } on failure.
   */
  function addFact(family, who, relation, of) {
    const name = cleanName(who);
    const rule = RELATIONS[relation];
    if (!name) return { error: 'no-name' };
    if (isNotName(name)) return { error: 'use-name' };
    if (!rule) return { error: 'no-relation' };
    if (!findPerson(family, of)) return { error: 'no-person' };

    let people = family.people;
    let person = findByName(family, name);
    if (!person) {
      person = newPerson(family, name, rule.gender);
      people = [...people, person];
    }
    if (person.id === of) return { error: 'same-person', person };
    if (person.gender !== rule.gender) return { error: 'gender', person };
    const known = family.facts.some(
      (f) => f.who === person.id && f.relation === relation && f.of === of
    );
    if (known) return { error: 'known', person };

    const next = {
      people,
      facts: [...family.facts, { who: person.id, relation, of }],
    };
    const problem = findProblem(next);
    return problem ? { error: problem, person } : { family: next };
  }

  /*
   * Adds a sentence typed as two names. `of` may be someone new, in which case
   * ofGender ('f' or 'm') is needed, because the sentence does not reveal it.
   * Returns the same results as addFact.
   */
  function addSentence(family, who, relation, of, ofGender) {
    const whoName = cleanName(who);
    const ofName = cleanName(of);
    if (!whoName || !ofName) return { error: 'no-name' };
    if (isNotName(whoName) || isNotName(ofName)) return { error: 'use-name' };
    if (!RELATIONS[relation]) return { error: 'no-relation' };

    const known = findByName(family, ofName);
    if (known) return addFact(family, whoName, relation, known.id);

    if (fold(whoName) === fold(ofName)) return { error: 'same-person' };
    if (ofGender !== 'f' && ofGender !== 'm') return { error: 'no-gender', person: { name: ofName } };
    const person = newPerson(family, ofName, ofGender);
    return addFact({ ...family, people: [...family.people, person] }, whoName, relation, person.id);
  }

  /* Forgets anyone that no fact mentions. */
  function tidy({ people, facts }) {
    const used = new Set(facts.flatMap((f) => [f.who, f.of]));
    return { people: people.filter((p) => used.has(p.id)), facts };
  }

  const removeFact = (family, index) =>
    tidy({ people: family.people, facts: family.facts.filter((_, i) => i !== index) });

  /* Finds a walk matching the pattern that never visits anyone twice. */
  function walk(links, path, pattern, target) {
    const here = path[path.length - 1];
    if (path.length > pattern.length) return here === target ? path : null;
    for (const next of links.get(here)[pattern[path.length - 1]]) {
      if (path.includes(next)) continue;
      const found = walk(links, [...path, next], pattern, target);
      if (found) return found;
    }
    return null;
  }

  function shortestWalk(links, from, to) {
    const seen = new Set([from]);
    const queue = [{ path: [from], pattern: '' }];
    while (queue.length) {
      const { path, pattern } = queue.shift();
      const here = path[path.length - 1];
      if (here === to) return { path, pattern };
      for (const link of ['M', 'P', 'S', 'C']) {
        for (const next of links.get(here)[link]) {
          if (seen.has(next)) continue;
          seen.add(next);
          queue.push({ path: [...path, next], pattern: pattern + link });
        }
      }
    }
    return null;
  }

  /*
   * What is `to` to `from`? Returns
   *   { term, pattern, genders, steps }
   *                    term is a name such as "aunt", or null if there is no
   *                    single word for it; pattern is the walk taken, and
   *                    genders those of everyone along it, from `from` to `to`
   *   null             if the two people are not connected
   * Each step reads "step.who is step.of's step.relation".
   */
  function relate(family, from, to) {
    if (from === to) return null;
    const links = buildGraph(family);
    const gender = (id) => findPerson(family, id).gender;
    const toSteps = (path, pattern) =>
      [...pattern].map((link, i) => ({
        who: path[i + 1],
        relation: SIMPLE_NAMES[link][gender(path[i + 1])],
        of: path[i],
      }));

    const describe = (term, path, pattern) => ({
      term,
      pattern,
      genders: path.map(gender),
      steps: toSteps(path, pattern),
    });

    for (const { names, patterns } of TERMS) {
      for (const pattern of patterns) {
        const path = walk(links, [from], pattern, to);
        if (path) return describe(names[gender(to)], path, pattern);
      }
    }
    const other = shortestWalk(links, from, to);
    return other ? describe(null, other.path, other.pattern) : null;
  }

  global.Kinship = {
    RELATIONS,
    TERMS,
    fold,
    isNotName,
    emptyFamily,
    cleanName,
    findPerson,
    findByName,
    buildGraph,
    findProblem,
    addFact,
    addSentence,
    tidy,
    removeFact,
    relate,
  };
})(globalThis);
