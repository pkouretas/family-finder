/*
 * Works out where everyone goes in the family tree. No screen code lives here:
 * layout() returns positions and lines, and app.js draws them.
 */
(function (global) {
  'use strict';

  const K = global.Kinship;

  const SIZE = {
    width: 128,     // one person's box
    height: 68,
    partnerGap: 40, // between neighbours in the same family group
    groupGap: 64,   // between separate groups on one row
    margin: 48,     // leaves room for the curve between two chosen people
    bracket: 14,    // how far a bracket line sticks out above or below a box
    lane: 14,       // between horizontal parent lines that would overlap
  };

  const mean = (list) => list.reduce((sum, n) => sum + n, 0) / list.length;

  /* Row number for everyone: parents are one row up, children one row down. */
  function findLevels(family, links) {
    const level = new Map();

    family.people.forEach(({ id: start }) => {
      if (level.has(start)) return;
      const component = [start];
      const marriages = [];
      const queue = [start];
      level.set(start, 0);

      const visit = (id, value) => {
        if (level.has(id)) return;
        level.set(id, value);
        component.push(id);
        queue.push(id);
      };

      // Blood links decide first; a marriage only places someone not yet placed.
      while (queue.length || marriages.length) {
        if (queue.length) {
          const id = queue.shift();
          const row = level.get(id);
          links.get(id).P.forEach((other) => visit(other, row - 1));
          links.get(id).S.forEach((other) => visit(other, row));
          links.get(id).C.forEach((other) => visit(other, row + 1));
          links.get(id).M.forEach((other) => marriages.push([other, row]));
        } else {
          visit(...marriages.shift());
        }
      }

      const top = Math.min(...component.map((id) => level.get(id)));
      component.forEach((id) => level.set(id, level.get(id) - top));
    });

    return level;
  }

  /* Married, or parents of the same child: they belong side by side. */
  function partnersOf(links, id) {
    const partners = new Set(links.get(id).M);
    links.get(id).C.forEach((child) => {
      links.get(child).P.forEach((other) => {
        if (other !== id) partners.add(other);
      });
    });
    return partners;
  }

  /*
   * Splits one row into groups of people connected sideways, each ordered so
   * that partners touch and brothers and sisters stay close together.
   */
  function orderRow(ids, links) {
    const inRow = new Set(ids);
    const done = new Set();

    const siblings = (id) => [id, ...[...links.get(id).S].filter((s) => inRow.has(s))];
    const spouses = (id) => [...partnersOf(links, id)].filter((s) => inRow.has(s));
    const canBranch = (id) => spouses(id).some((s) => !done.has(s));

    function place(entry) {
      if (done.has(entry)) return [];
      const members = siblings(entry).filter((id) => !done.has(id));
      members.forEach((id) => done.add(id));
      const rest = members.filter((id) => id !== entry);
      const ordered = [entry, ...rest.filter((id) => !canBranch(id)), ...rest.filter(canBranch)];
      return ordered.flatMap((id) => [id, ...spouses(id).flatMap(place)]);
    }

    /* The first group may grow in both directions. */
    function start(first) {
      const members = siblings(first);
      members.forEach((id) => done.add(id));
      const married = members.filter(canBranch);
      const single = members.filter((id) => !married.includes(id));
      const branches = married.flatMap((id) => spouses(id).filter((s) => !done.has(s)));

      if (branches.length < 2) {
        return [...single, ...married].flatMap((id) => [id, ...spouses(id).flatMap(place)]);
      }
      const [head, ...others] = married;
      const left = place(spouses(head).find((s) => !done.has(s))).reverse();
      return [
        ...left,
        head,
        ...single,
        ...[...others, head].flatMap((id) => {
          const after = spouses(id).flatMap(place);
          return id === head ? after : [id, ...after];
        }),
      ];
    }

    const groups = [];
    ids.forEach((id) => {
      if (!done.has(id)) groups.push(start(id));
    });
    return groups;
  }

  const slot = SIZE.width + SIZE.partnerGap;
  const groupWidth = (group) => group.length * slot - SIZE.partnerGap;

  /*
   * Moves each group as close as possible to where it wants to be, keeping the
   * order and never overlapping (pool adjacent violators).
   */
  function spread(groups, wanted) {
    let used = 0;
    const blocks = [];
    groups.forEach((group, i) => {
      let block = { sum: (wanted[i] - used) * group.length, weight: group.length, count: 1 };
      used += groupWidth(group) + SIZE.groupGap;
      while (blocks.length) {
        const before = blocks[blocks.length - 1];
        if (before.sum / before.weight <= block.sum / block.weight) break;
        blocks.pop();
        block = {
          sum: before.sum + block.sum,
          weight: before.weight + block.weight,
          count: before.count + block.count,
        };
      }
      blocks.push(block);
    });

    const shifts = blocks.flatMap((b) => Array(b.count).fill(b.sum / b.weight));
    let offset = 0;
    return groups.map((group, i) => {
      const left = shifts[i] + offset;
      offset += groupWidth(group) + SIZE.groupGap;
      return left;
    });
  }

  /* Left edge of everyone, pulling parents and children towards each other. */
  function placeAcross(rows, links) {
    const x = new Map();
    const apply = (row, lefts) => {
      row.forEach((group, i) => group.forEach((id, j) => x.set(id, lefts[i] + j * slot)));
    };
    rows.forEach((row) => apply(row, spread(row, row.map(() => 0))));

    const settle = (index, link) => {
      const row = rows[index];
      const moves = row.map((group) => {
        const target = (id) => {
          const others = [...links.get(id)[link]].filter((o) => x.has(o));
          return others.length ? mean(others.map((o) => x.get(o))) : null;
        };
        // Try the group both ways round and keep whichever needs less stretching.
        const options = [group, [...group].reverse()].map((order) => {
          const offsets = [];
          order.forEach((id, j) => {
            const t = target(id);
            if (t !== null) offsets.push(t - j * slot);
          });
          const current = Math.min(...group.map((id) => x.get(id)));
          const left = offsets.length ? mean(offsets) : current;
          const stretch = offsets.reduce((sum, o) => sum + Math.abs(o - left), 0);
          return { order, left, stretch };
        });
        return options[1].stretch < options[0].stretch - 1 ? options[1] : options[0];
      });
      moves.sort((a, b) => a.left + groupWidth(a.order) / 2 - (b.left + groupWidth(b.order) / 2));
      rows[index] = moves.map((m) => m.order);
      apply(rows[index], spread(rows[index], moves.map((m) => m.left)));
    };

    for (let pass = 0; pass < 6; pass += 1) {
      for (let i = 1; i < rows.length; i += 1) settle(i, 'P');
      for (let i = rows.length - 2; i >= 0; i -= 1) settle(i, 'C');
    }

    const shift = SIZE.margin - Math.min(...x.values());
    x.forEach((value, id) => x.set(id, value + shift));
    return x;
  }

  /*
   * Returns { width, height, nodes, lines }.
   *   nodes: { id, level, x, y, width, height }
   *   lines: { kind: 'married' | 'sibling' | 'child', ids, points: [[x, y], …] }
   */
  function layout(family) {
    if (!family.people.length) return { width: 0, height: 0, nodes: [], lines: [] };
    const links = K.buildGraph(family);
    const level = findLevels(family, links);
    const depth = Math.max(...level.values()) + 1;
    const rows = Array.from({ length: depth }, (_, i) =>
      orderRow(family.people.map((p) => p.id).filter((id) => level.get(id) === i), links)
    );
    const x = placeAcross(rows, links);
    const middle = (id) => x.get(id) + SIZE.width / 2;
    const adjacent = (a, b) =>
      level.get(a) === level.get(b) && Math.abs(Math.abs(x.get(a) - x.get(b)) - slot) < 1;

    // One entry for each set of parents and the children they share.
    const units = new Map();
    family.people.forEach(({ id }) => {
      const parents = [...links.get(id).P].sort();
      if (!parents.length) return;
      const key = parents.join('+');
      if (!units.has(key)) units.set(key, { parents, children: [] });
      units.get(key).children.push(id);
    });

    // Give overlapping horizontal parent lines their own height.
    units.forEach((unit) => {
      const [a, b] = unit.parents;
      unit.joined = Boolean(b) && links.get(a).M.has(b) && adjacent(a, b);
      unit.drops = unit.joined ? [(middle(a) + middle(b)) / 2] : unit.parents.map(middle);
      const across = [...unit.drops, ...unit.children.map(middle)];
      unit.from = Math.min(...across);
      unit.to = Math.max(...across);
      unit.level = Math.min(...unit.children.map((id) => level.get(id)));
    });
    const lanes = Array.from({ length: depth }, () => []);
    [...units.values()]
      .sort((a, b) => a.from - b.from)
      .forEach((unit) => {
        const taken = lanes[unit.level];
        let lane = taken.findIndex((end) => end + SIZE.lane < unit.from);
        if (lane === -1) lane = taken.length;
        taken[lane] = unit.to;
        unit.lane = lane;
      });

    const y = [];
    let top = SIZE.margin;
    for (let i = 0; i < depth; i += 1) {
      if (i > 0) top += SIZE.height + 56 + Math.max(0, lanes[i].length - 1) * SIZE.lane;
      y.push(top);
    }

    const nodes = family.people.map(({ id }) => ({
      id,
      level: level.get(id),
      x: x.get(id),
      y: y[level.get(id)],
      width: SIZE.width,
      height: SIZE.height,
    }));
    const nodeY = (id) => y[level.get(id)];
    const midY = (id) => nodeY(id) + SIZE.height / 2;
    const lines = [];

    /* A line between two people on (normally) the same row. */
    function sideways(kind, a, b) {
      const [left, right] = x.get(a) < x.get(b) ? [a, b] : [b, a];
      let points;
      if (adjacent(left, right)) {
        points = [[x.get(left) + SIZE.width, midY(left)], [x.get(right), midY(right)]];
      } else if (level.get(left) === level.get(right)) {
        // Someone is in between: go over (siblings) or under (married).
        const edge = kind === 'sibling' ? nodeY(left) : nodeY(left) + SIZE.height;
        const out = kind === 'sibling' ? edge - SIZE.bracket : edge + SIZE.bracket;
        points = [[middle(left), edge], [middle(left), out], [middle(right), out], [middle(right), edge]];
      } else {
        points = [[middle(left), midY(left)], [middle(right), midY(right)]];
      }
      lines.push({ kind, ids: [left, right], points });
    }

    const married = new Set();
    family.people.forEach(({ id }) => {
      links.get(id).M.forEach((other) => {
        const key = [id, other].sort().join('+');
        if (married.has(key)) return;
        married.add(key);
        sideways('married', id, other);
      });
    });

    // Brothers and sisters with parents are joined by the parent line instead.
    const grouped = new Set();
    family.people.forEach(({ id }) => {
      if (grouped.has(id) || links.get(id).P.size || !links.get(id).S.size) return;
      const group = [id, ...links.get(id).S].sort((a, b) => x.get(a) - x.get(b));
      group.forEach((member) => grouped.add(member));
      for (let i = 1; i < group.length; i += 1) sideways('sibling', group[i - 1], group[i]);
    });

    units.forEach((unit) => {
      const busY = y[unit.level] - 28 - unit.lane * SIZE.lane;
      const add = (ids, points) => lines.push({ kind: 'child', ids, points });
      unit.drops.forEach((dropX, i) => {
        const parent = unit.parents[i];
        const startY = unit.joined ? midY(parent) : nodeY(parent) + SIZE.height;
        add(unit.joined ? unit.parents : [parent], [[dropX, startY], [dropX, busY]]);
      });
      add([...unit.parents, ...unit.children], [[unit.from, busY], [unit.to, busY]]);
      unit.children.forEach((child) => {
        add([child], [[middle(child), busY], [middle(child), nodeY(child)]]);
      });
    });

    return {
      width: Math.max(...nodes.map((n) => n.x + n.width)) + SIZE.margin,
      height: Math.max(...nodes.map((n) => n.y + n.height)) + SIZE.margin,
      nodes,
      lines,
    };
  }

  /*
   * A curve joining two chosen boxes, as { start, control, end } of a quadratic
   * curve. It bows away from the straight route so that it does not hide the
   * family lines: over the top on one row, otherwise out to the right.
   */
  function curveBetween(a, b) {
    const centre = (n) => [n.x + n.width / 2, n.y + n.height / 2];
    const [ax, ay] = centre(a);
    const [bx, by] = centre(b);

    if (a.y === b.y) {
      const rise = Math.min(2 * (SIZE.margin - 4), 48 + Math.abs(bx - ax) / 10);
      return { start: [ax, a.y], control: [(ax + bx) / 2, a.y - rise], end: [bx, b.y] };
    }

    const dx = bx - ax;
    const dy = by - ay;
    // How far along the straight route each end leaves its box.
    const edge = Math.min(a.width / 2 / Math.abs(dx), a.height / 2 / Math.abs(dy));
    const side = dy > 0 ? 1 : -1;
    const bow = 60 / Math.hypot(dx, dy);
    return {
      start: [ax + dx * edge, ay + dy * edge],
      control: [(ax + bx) / 2 + side * dy * bow, (ay + by) / 2 - side * dx * bow],
      end: [bx - dx * edge, by - dy * edge],
    };
  }

  global.Tree = { layout, curveBetween };
})(globalThis);
