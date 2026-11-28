/* Layout rules for the family tree. Runs after kinship.test.js. */
(function () {
  const K = globalThis.Kinship;
  let passed = 0;
  const failures = [];

  function ok(label, condition) {
    if (condition) passed += 1;
    else failures.push(label);
  }

  const startWith = (name, gender) => ({ people: [{ id: 'p1', name, gender }], facts: [] });

  function build(name, gender, facts) {
    return facts.reduce((family, [who, relation, of]) => {
      const result = K.addFact(family, who, relation, K.findByName(family, of).id);
      if (result.error) throw new Error(`${who} ${relation} ${of}: ${result.error}`);
      return result.family;
    }, startWith(name, gender));
  }

  /* Rules every tree must follow, whatever the family. */
  function checkRules(label, family) {
    const tree = Tree.layout(family);
    const links = K.buildGraph(family);
    const node = new Map(tree.nodes.map((n) => [n.id, n]));

    ok(`${label}: everyone drawn once`, node.size === family.people.length);
    ok(`${label}: inside the picture`, tree.nodes.every(
      (n) => n.x >= 0 && n.y >= 0 && n.x + n.width <= tree.width && n.y + n.height <= tree.height
    ));
    ok(`${label}: no overlapping boxes`, tree.nodes.every((a) => tree.nodes.every(
      (b) => a === b || a.y !== b.y || Math.abs(a.x - b.x) >= a.width
    )));
    ok(`${label}: real numbers only`, tree.lines.every(
      (l) => l.points.every((p) => p.every(Number.isFinite))
    ));
    family.people.forEach(({ id }) => {
      links.get(id).P.forEach((parent) => {
        ok(`${label}: parent above child`, node.get(parent).y < node.get(id).y);
        ok(`${label}: parent and child joined`, tree.lines.some(
          (l) => l.kind === 'child' && l.ids.includes(parent) && l.ids.includes(id)
        ));
      });
      links.get(id).S.forEach((s) => {
        ok(`${label}: brothers and sisters level`, node.get(s).y === node.get(id).y);
      });
    });
    return { tree, node: (name) => node.get(K.findByName(family, name).id) };
  }

  const lineBetween = (family, tree, kind, a, b) => tree.lines.find((l) => l.kind === kind
    && [a, b].every((name) => l.ids.includes(K.findByName(family, name).id)));

  // Example 1: sisters side by side, daughter below her mom.
  const ioanna = build('Ioanna', 'f', [
    ['Lillian', 'mom', 'Ioanna'],
    ['Maria', 'sister', 'Lillian'],
  ]);
  let t = checkRules('Ioanna', ioanna);
  ok('sisters share a row', t.node('Lillian').y === t.node('Maria').y);
  ok('mom is above', t.node('Lillian').y < t.node('Ioanna').y);
  ok('child under mom', t.node('Lillian').x === t.node('Ioanna').x);
  const sisters = lineBetween(ioanna, t.tree, 'sibling', 'Lillian', 'Maria');
  ok('sisters joined by a flat line', sisters && sisters.points.length === 2
    && sisters.points[0][1] === sisters.points[1][1]);

  // Example 2: everyone on one row, joined sideways.
  const panos = build('Panos', 'm', [
    ['Lillian', 'wife', 'Panos'],
    ['Konstantinos', 'brother', 'Lillian'],
  ]);
  t = checkRules('Panos', panos);
  ok('one row', new Set(t.tree.nodes.map((n) => n.y)).size === 1);
  ok('couple joined', lineBetween(panos, t.tree, 'married', 'Panos', 'Lillian')?.points.length === 2);
  ok('siblings joined', lineBetween(panos, t.tree, 'sibling', 'Lillian', 'Konstantinos')?.points.length === 2);

  // A couple's child hangs from the middle of them.
  const couple = build('Alex', 'm', [
    ['Eva', 'mom', 'Alex'],
    ['Nick', 'dad', 'Alex'],
    ['Eva', 'wife', 'Nick'],
  ]);
  t = checkRules('couple', couple);
  ok('child centred', t.node('Alex').x === (t.node('Eva').x + t.node('Nick').x) / 2);

  // Parents who are not said to be married get no marriage line.
  const apart = build('Alex', 'm', [['Eva', 'mom', 'Alex'], ['Nick', 'dad', 'Alex']]);
  t = checkRules('co-parents', apart);
  ok('no invented marriage', !t.tree.lines.some((l) => l.kind === 'married'));

  // Both sides married: partners stay next to each other.
  const big = build('Alex', 'm', [
    ['Eva', 'mom', 'Alex'], ['Nick', 'dad', 'Alex'], ['Nick', 'husband', 'Eva'],
    ['Zoe', 'sister', 'Alex'], ['Rose', 'mom', 'Eva'], ['Tom', 'brother', 'Eva'],
    ['Kate', 'wife', 'Tom'], ['Leo', 'son', 'Tom'], ['Mia', 'wife', 'Alex'],
    ['Sam', 'son', 'Alex'], ['Olga', 'mom', 'Mia'], ['Ivy', 'sister', 'Mia'],
    ['Max', 'husband', 'Ivy'], ['Pia', 'daughter', 'Ivy'],
  ]);
  t = checkRules('big', big);
  [['Eva', 'Nick'], ['Tom', 'Kate'], ['Alex', 'Mia'], ['Ivy', 'Max']].forEach(([a, b]) => {
    ok(`${a} next to ${b}`, lineBetween(big, t.tree, 'married', a, b)?.points.length === 2);
  });
  ok('four generations', new Set(t.tree.nodes.map((n) => n.y)).size === 4);

  // Unusual shapes must still draw.
  checkRules('one person', startWith('Solo', 'f'));
  checkRules('nobody', K.emptyFamily());
  checkRules('two wives', build('Al', 'm', [['Bea', 'wife', 'Al'], ['Cat', 'wife', 'Al']]));
  checkRules('removed link', K.removeFact(ioanna, 0));

  checkRules('unconnected', K.addSentence(ioanna, 'Nora', 'mom', 'Ben', 'm').family);

  // The curve between two chosen people starts and ends on them, inside the picture.
  const whole = Tree.layout(big);
  const onEdge = ([x, y], n) => x >= n.x - 0.01 && x <= n.x + n.width + 0.01
    && y >= n.y - 0.01 && y <= n.y + n.height + 0.01;
  whole.nodes.forEach((a) => whole.nodes.forEach((b) => {
    if (a === b) return;
    const { start, control, end } = Tree.curveBetween(a, b);
    const inside = Array.from({ length: 21 }, (_, i) => i / 20).every((t) => [0, 1].every((k) => {
      const v = (1 - t) ** 2 * start[k] + 2 * (1 - t) * t * control[k] + t ** 2 * end[k];
      return v >= 0 && v <= [whole.width, whole.height][k];
    }));
    ok(`curve ${a.id}-${b.id} inside`, inside);
    ok(`curve ${a.id}-${b.id} joins them`, onEdge(start, a) && onEdge(end, b));
    ok(`curve ${a.id}-${b.id} bows`, a.y === b.y
      ? control[1] < a.y
      : control[0] > (a.x + b.x + a.width) / 2);
  }));

  // Many random families, built only from facts the app accepts.
  let seed = 7;
  const random = (n) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const relations = Object.keys(K.RELATIONS);
  for (let run = 0; run < 300; run += 1) {
    let family = startWith('Mo', 'f');
    for (let i = 0; i < 25; i += 1) {
      const of = family.people[random(family.people.length)].id;
      const who = random(4) ? `N${i}` : family.people[random(family.people.length)].name;
      family = K.addFact(family, who, relations[random(relations.length)], of).family || family;
    }
    const before = failures.length;
    try {
      const tree = Tree.layout(family);
      ok(`random ${run}: boxes apart`, tree.nodes.every((a) => tree.nodes.every(
        (b) => a === b || a.y !== b.y || Math.abs(a.x - b.x) >= a.width
      )));
      ok(`random ${run}: everyone drawn`, tree.nodes.length === family.people.length);
    } catch (error) {
      failures.push(`random ${run}: ${error}`);
    }
    if (failures.length > before) break;
  }

  failures.slice(0, 20).forEach((f) => print('FAIL ' + f));
  print(`tree: ${passed} passed, ${failures.length} failed`);
  if (failures.length) throw new Error('Tree tests failed');
})();
