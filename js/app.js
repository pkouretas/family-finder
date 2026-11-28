/* Screen handling. Relationship logic is in kinship.js, wording in i18n.js. */
(function () {
  'use strict';

  const K = globalThis.Kinship;
  const Tree = globalThis.Tree;
  const { languages } = globalThis.I18n;
  const STORAGE_KEY = 'family-finder';
  const LANGUAGE_KEY = 'family-finder-language';

  const ICONS = {
    mom: '👩', dad: '👨', sister: '👧', brother: '👦',
    wife: '👰', husband: '🤵', daughter: '👧', son: '👦',
  };

  const $ = (id) => document.getElementById(id);

  let family = load();
  let lang = loadLanguage();
  let hasPicked = false;
  let drawnNodes = []; // where each person is in the tree on screen

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && !K.findProblem(saved)) return K.tidy(saved);
    } catch (e) {
      // Nothing usable was saved, so start fresh.
    }
    return K.emptyFamily();
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(family));
    } catch (e) {
      // Storage can be blocked; the app still works until the page is closed.
    }
  }

  function loadLanguage() {
    try {
      return languages[localStorage.getItem(LANGUAGE_KEY)] || languages.en;
    } catch (e) {
      return languages.en;
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const person = (id) => K.findPerson(family, id);

  const chosen = (group) => document.querySelector(`input[name="${group}"]:checked`)?.value;

  /* Puts every fixed piece of text on the page into the current language. */
  function applyLanguage() {
    document.documentElement.lang = lang.code;
    document.title = lang.ui.title;
    const fill = (marker, apply) => {
      document.querySelectorAll(`[${marker}]`).forEach((node) => {
        apply(node, lang.ui[node.getAttribute(marker)]);
      });
    };
    fill('data-i18n', (node, text) => { node.textContent = text; });
    fill('data-i18n-label', (node, text) => node.setAttribute('aria-label', text));
    fill('data-i18n-title', (node, text) => node.setAttribute('title', text));
    fill('data-i18n-placeholder', (node, text) => node.setAttribute('placeholder', text));

    const selected = $('relation').value;
    $('relation').replaceChildren(
      new Option(lang.ui.choose, ''),
      ...Object.keys(K.RELATIONS).map((r) => new Option(`${ICONS[r]} ${lang.relation(r)}`, r))
    );
    $('relation').value = selected;

    document.querySelectorAll('[data-lang]').forEach((button) => {
      button.setAttribute('aria-pressed', button.dataset.lang === lang.code);
    });
  }

  /* Orders the gaps of a sentence and writes the words around them. */
  function arrange(container, frame) {
    const parts = frame.order.map((part) => container.querySelector(`[data-part="${part}"]`));
    // Moving a gap takes the cursor out of it, so only move when needed.
    if (parts.some((part, i) => container.children[i] !== part)) container.append(...parts);
    parts.forEach((part, i) => {
      const [before, after] = frame[frame.order[i]];
      part.querySelector('.pre').textContent = before;
      part.querySelector('.post').textContent = after;
    });
  }

  /* Section 1's sentence: words such as "the" can depend on who is named. */
  function renderFactFrame() {
    const who = K.findByName(family, $('who').value);
    const of = lang.findOwner(family, $('of').value);
    const relation = $('relation').value;
    arrange($('fact-sentence'), lang.frame(
      who?.gender || K.RELATIONS[relation]?.gender || null,
      of?.gender || chosen('of-gender') || null
    ));
  }

  /* A new name in the second gap needs one more answer: girl or boy? */
  function renderGenderQuestion() {
    const of = K.cleanName($('of').value);
    const isNew = Boolean(of) && !lang.findOwner(family, of);
    $('of-gender').hidden = !(isNew && $('relation').value);
    $('of-gender-question').textContent = lang.genderQuestion(of);
    renderFactFrame();
  }

  /* Names already entered are offered as suggestions in both gaps. */
  function renderNames() {
    $('known-names').replaceChildren(...family.people.map((p) => new Option(p.name)));
    $('known-owners').replaceChildren(...family.people.map((p) => new Option(lang.owner(p))));
  }

  /* Writes a known name in the second gap the way the sentence needs it. */
  function showAsOwner(known) {
    if (known) $('of').value = lang.owner(known);
  }

  function svg(tag, attributes, text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const shorten = (text, max) => {
    const letters = [...text];
    return letters.length > max ? letters.slice(0, max - 1).join('') + '…' : text;
  };

  /* Scrolls a wide tree so that the person added last is in view. */
  function showNewest(nodes, width) {
    const newest = nodes[nodes.length - 1];
    if (!newest) return;
    const scale = $('tree').firstChild.getBoundingClientRect().width / width;
    $('tree').scrollLeft = (newest.x + newest.width / 2) * scale - $('tree').clientWidth / 2;
  }

  function renderTree() {
    const { width, height, nodes, lines } = Tree.layout(family);
    const drawing = svg('svg', { width, height, viewBox: `0 0 ${width} ${height}` });
    drawnNodes = nodes;

    // Lines go first so that boxes and hearts sit on top of them.
    lines.forEach((line) => {
      drawing.append(svg('polyline', {
        class: `line ${line.kind}`,
        points: line.points.map((p) => p.join(',')).join(' '),
      }));
    });
    lines.filter((line) => line.kind === 'married').forEach((line) => {
      // The heart sits halfway along the flat part of the line.
      const [a, b] = line.points.length === 4 ? line.points.slice(1, 3) : line.points;
      drawing.append(svg('text', {
        class: 'heart', x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2,
      }, '💙'));
    });

    nodes.forEach((node) => {
      const { name, gender } = person(node.id);
      const box = svg('g', {
        class: `person ${gender}`,
        'data-id': node.id,
        transform: `translate(${node.x} ${node.y})`,
      });
      const centre = node.width / 2;
      box.append(
        svg('title', {}, name),
        svg('rect', { width: node.width, height: node.height, rx: 14 }),
        svg('text', { class: 'face', x: centre, y: 23 }, gender === 'f' ? '👧' : '👦'),
        svg('text', { class: 'name', x: centre, y: 50 }, shorten(name, 14))
      );
      drawing.append(box);
    });

    // A wide tree shrinks a little to fit, then scrolls sideways.
    drawing.style.minWidth = `${width * 0.75}px`;
    $('tree').replaceChildren(...(nodes.length ? [drawing] : []));
    showNewest(nodes, width);

    // The key only explains lines that are on screen.
    document.querySelectorAll('[data-kinds]').forEach((item) => {
      const kinds = item.dataset.kinds.split(' ');
      item.hidden = !lines.some((line) => kinds.includes(line.kind));
    });

    $('tree-hint').hidden = family.facts.length > 0;
    $('facts-panel').hidden = family.facts.length === 0;
  }

  /*
   * Marks the two people from section 3 on the tree: both boxes outlined and
   * joined by dots, with an eye on the second one, whose relative is being named.
   */
  function highlightInTree(first, second) {
    const drawing = $('tree').querySelector('svg');
    if (!drawing) return;
    drawing.querySelector('.focus-layer')?.remove();
    drawing.querySelectorAll('.person').forEach((box) => {
      box.classList.toggle('focus', [first, second].includes(box.dataset.id));
    });

    const [a, b] = [first, second].map((id) => drawnNodes.find((node) => node.id === id));
    const layer = svg('g', { class: 'focus-layer' });
    if (a && b && a !== b) {
      const { start, control, end } = Tree.curveBetween(a, b);
      layer.append(svg('path', { class: 'focus-line', d: `M ${start} Q ${control} ${end}` }));
    }
    if (b) {
      const eye = svg('g', { class: 'eye', transform: `translate(${b.x + b.width - 18} ${b.y + 18})` });
      eye.append(
        svg('title', {}, lang.eye(person(second))),
        svg('circle', { r: 13 }),
        svg('text', {}, '👁️')
      );
      layer.append(eye);
    }
    drawing.append(layer);
  }

  function renderFacts() {
    $('facts').replaceChildren(
      ...family.facts.map((f, index) => {
        const item = el('li', 'fact');
        const text = lang.statement(person(f.who), lang.relation(f.relation), person(f.of)).join('');
        const remove = el('button', 'remove', '✕');
        remove.type = 'button';
        remove.setAttribute('aria-label', lang.remove(text));
        remove.addEventListener('click', () => {
          family = K.removeFact(family, index);
          $('error').textContent = '';
          save();
          render();
        });
        item.append(el('span', null, `${ICONS[f.relation]} ${text}`), remove);
        return item;
      })
    );
  }

  function renderCompare() {
    const show = family.people.length > 1;
    $('compare').hidden = !show;
    if (!show) return;

    // Until a choice is made, show the first and the last person added.
    // A choice is then kept, including a gap that was cleared on purpose.
    const fill = (select, fallback, label) => {
      const previous = select.value;
      select.replaceChildren(
        new Option(lang.ui.choose, ''),
        ...family.people.map((p) => new Option(label(p), p.id))
      );
      const keep = hasPicked && (previous === '' || K.findPerson(family, previous));
      select.value = keep ? previous : fallback;
    };
    fill($('compare-who'), family.people[family.people.length - 1].id, (p) => p.name);
    fill($('compare-of'), family.people[0].id, lang.owner);
    renderComparison();
  }

  /* One word if there is one, otherwise a chain such as "mom's brother's son". */
  const describe = (found) => lang.word(found) || lang.chain(found);

  /* Fills the last gap of "who is of's …". */
  function renderComparison() {
    const who = $('compare-who').value;
    const of = $('compare-of').value;
    const both = Boolean(who && of);
    const found = both && who !== of ? K.relate(family, of, who) : null;
    arrange($('compare-sentence'), lang.frame(person(who)?.gender, person(of)?.gender));
    $('compare-answer').textContent = found ? describe(found) : '?';

    // The same relationship seen the other way round.
    let reverse = [];
    if (found) {
      const back = describe(K.relate(family, who, of));
      const [before, word, after] = lang.statement(person(of), back, person(who));
      reverse = [before, el('strong', null, word), after];
    }
    $('compare-reverse').replaceChildren(...reverse);
    highlightInTree(who, of);

    let note = '';
    if (both && who === of) note = lang.ui.pickDifferent;
    else if (both && !found) note = lang.notRelated(person(who), person(of));
    $('compare-note').textContent = note;
  }

  function render() {
    renderNames();
    renderGenderQuestion();
    renderTree();
    renderFacts();
    renderCompare();
  }

  $('fact-form').addEventListener('input', (event) => {
    // A different name means the girl-or-boy answer no longer applies.
    if (event.target.id === 'of') {
      document.querySelectorAll('input[name="of-gender"]').forEach((i) => { i.checked = false; });
    }
    $('error').textContent = '';
    renderGenderQuestion();
  });

  $('of').addEventListener('change', () => showAsOwner(lang.findOwner(family, $('of').value)));

  $('fact-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const relation = $('relation').value;
    const gender = chosen('of-gender');
    let of = K.cleanName($('of').value);
    // The second name may be typed in another form, such as the Greek genitive.
    const known = lang.findOwner(family, of);
    if (known) of = known.name;
    else if (gender) of = lang.newName(of, gender);
    const result = K.addSentence(family, $('who').value, relation, of, gender);
    if (result.error) {
      renderGenderQuestion();
      $('error').textContent = lang.error(result, relation);
      return;
    }
    family = result.family;
    $('fact-form').reset();
    $('error').textContent = '';
    save();
    render();
    $('who').focus();
  });

  ['compare-who', 'compare-of'].forEach((id) => {
    $(id).addEventListener('change', () => {
      hasPicked = true;
      renderComparison();
    });
  });

  $('compare-swap').addEventListener('click', () => {
    const who = $('compare-who');
    const of = $('compare-of');
    [who.value, of.value] = [of.value, who.value];
    hasPicked = true;
    renderComparison();
  });

  $('compare-clear').addEventListener('click', () => {
    $('compare-who').value = '';
    $('compare-of').value = '';
    hasPicked = true;
    renderComparison();
  });

  $('reset').addEventListener('click', () => {
    if (!confirm(lang.ui.confirmReset)) return;
    family = K.emptyFamily();
    hasPicked = false;
    $('fact-form').reset();
    $('error').textContent = '';
    save();
    render();
  });

  document.querySelectorAll('[data-lang]').forEach((button) => {
    button.addEventListener('click', () => {
      const typedOwner = lang.findOwner(family, $('of').value);
      lang = languages[button.dataset.lang];
      try {
        localStorage.setItem(LANGUAGE_KEY, lang.code);
      } catch (e) {
        // The choice then lasts only until the page is closed.
      }
      $('error').textContent = '';
      applyLanguage();
      showAsOwner(typedOwner);
      render();
    });
  });

  applyLanguage();
  render();
})();
