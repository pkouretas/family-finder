/* Wording in each language. Runs after the other tests. */
(function () {
  const K = globalThis.Kinship;
  const { languages: { en, el }, genitive, nominative } = globalThis.I18n;
  let passed = 0;
  const failures = [];

  function check(label, actual, expected) {
    if (actual === expected) passed += 1;
    else failures.push(`${label}: expected ${expected}, got ${actual}`);
  }

  /* facts are [who, relation, of, gender of `of` if new] */
  function build(facts) {
    return facts.reduce((family, [who, relation, of, gender]) => {
      const result = K.addSentence(family, who, relation, of, gender);
      if (result.error) throw new Error(`${who} ${relation} ${of}: ${result.error}`);
      return result.family;
    }, K.emptyFamily());
  }

  const get = (family, name) => K.findByName(family, name);

  /* The sentence "who is of's …" as shown in the given language. */
  function say(lang, family, who, of) {
    const found = K.relate(family, get(family, of).id, get(family, who).id);
    return lang.statement(get(family, who), lang.word(found) || lang.chain(found), get(family, of)).join('');
  }

  // Both languages offer the same things.
  const keys = (object) => Object.keys(object).sort().join();
  check('same properties', keys(el), keys(en));
  check('same page text', keys(el.ui), keys(en.ui));
  check('no blank text', Object.values(el.ui).concat(Object.values(en.ui)).every(Boolean), true);

  // Names after "του" and "της", and back again.
  [
    ['Ιωάννα', 'f', 'Ιωάννας'], ['Μαρία', 'f', 'Μαρίας'], ['Ελένη', 'f', 'Ελένης'],
    ['Ζωή', 'f', 'Ζωής'], ['Μάρω', 'f', 'Μάρως'],
    ['Πάνος', 'm', 'Πάνου'], ['Κωνσταντίνος', 'm', 'Κωνσταντίνου'], ['Γιώργος', 'm', 'Γιώργου'],
    ['Κώστας', 'm', 'Κώστα'], ['Δημήτρης', 'm', 'Δημήτρη'], ['Νικολός', 'm', 'Νικολού'],
    ['Παναγιωτής', 'm', 'Παναγιωτή'], ['Μαρία Β', 'f', 'Μαρίας Β'], ['ΠΑΝΟΣ', 'm', 'ΠΑΝΟΥ'],
    ['Lillian', 'f', 'Lillian'], ['Panos', 'm', 'Panos'], ['Λίλιαν', 'f', 'Λίλιαν'],
  ].forEach(([name, gender, expected]) => {
    check(`genitive of ${name}`, genitive(name, gender), expected);
    check(`back from ${expected}`, nominative(expected, gender), name);
    check(`${name} left alone`, nominative(name, gender), name);
  });

  // The two examples from the brief, in Greek.
  const ioanna = build([['Λίλιαν', 'mom', 'Ιωάννα', 'f'], ['Μαρία', 'sister', 'Λίλιαν']]);
  check('aunt', say(el, ioanna, 'Μαρία', 'Ιωάννα'), 'Η Μαρία είναι θεία της Ιωάννας');
  check('niece', say(el, ioanna, 'Ιωάννα', 'Μαρία'), 'Η Ιωάννα είναι ανιψιά της Μαρίας');
  check('English unchanged', say(en, ioanna, 'Μαρία', 'Ιωάννα'), "Μαρία is Ιωάννα's aunt");

  const panos = build([['Λίλιαν', 'wife', 'Πάνος', 'm'], ['Κωνσταντίνος', 'brother', 'Λίλιαν']]);
  check('wife\'s brother', say(el, panos, 'Κωνσταντίνος', 'Πάνος'), 'Ο Κωνσταντίνος είναι κουνιάδος του Πάνου');
  check('sister\'s husband', say(el, panos, 'Πάνος', 'Κωνσταντίνος'), 'Ο Πάνος είναι γαμπρός του Κωνσταντίνου');

  // Relatives through two marriages.
  const sisters = build([
    ['Άννα', 'wife', 'Νίκος', 'm'], ['Εύα', 'sister', 'Άννα'], ['Πέτρος', 'husband', 'Εύα'],
  ]);
  check('men married to sisters', say(el, sisters, 'Πέτρος', 'Νίκος'), 'Ο Πέτρος είναι μπατζανάκης/σύγαμπρος του Νίκου');
  const brothers = build([
    ['Άρης', 'husband', 'Ρένα', 'f'], ['Τάκης', 'brother', 'Άρης'], ['Δώρα', 'wife', 'Τάκης'],
  ]);
  check('women married to brothers', say(el, brothers, 'Δώρα', 'Ρένα'), 'Η Δώρα είναι συννυφάδα της Ρένας');
  const mixed = build([
    ['Νίκος', 'husband', 'Άννα', 'f'], ['Εύα', 'sister', 'Νίκος'], ['Πέτρος', 'husband', 'Εύα'],
  ]);
  check('no word, so a chain', say(el, mixed, 'Πέτρος', 'Άννα'),
    'Ο Πέτρος είναι άντρας της αδερφής του άντρα της Άννας');

  const far = build([
    ['Εύα', 'mom', 'Αλέξης', 'm'], ['Τόμας', 'brother', 'Εύα'], ['Λέων', 'son', 'Τόμας'], ['Ούνα', 'wife', 'Λέων'],
  ]);
  check('chain', say(el, far, 'Ούνα', 'Αλέξης'),
    'Η Ούνα είναι γυναίκα του γιου του αδερφού της μαμάς του Αλέξη');
  check('boy cousin', say(el, far, 'Λέων', 'Αλέξης'), 'Ο Λέων είναι ξάδερφος του Αλέξη');

  // Every relationship name has a Greek word (two marriages may need a chain).
  K.TERMS.forEach(({ names, patterns }) => {
    patterns.filter((pattern) => pattern !== 'MSM').forEach((pattern) => {
      ['f', 'm'].forEach((gender) => {
        const word = el.word({ term: names[gender], pattern, genders: [...pattern, gender].map(() => gender) });
        check(`word for ${pattern} ${gender}`, /^\p{Script=Greek}[\p{Script=Greek} ]+$/u.test(word), true);
      });
    });
  });

  // Typing names.
  check('genitive finds the person', el.findOwner(ioanna, 'Ιωάννας')?.name, 'Ιωάννα');
  check('capitals and no accents', el.findOwner(ioanna, 'ΙΩΑΝΝΑ')?.name, 'Ιωάννα');
  check('accent may move', el.findOwner(build([['Εύα', 'mom', 'Νικόλαος', 'm']]), 'Νικολάου')?.name, 'Νικόλαος');
  check('unknown name', el.findOwner(ioanna, 'Ελένης'), undefined);
  check('new name stored plainly', el.newName('Πάνου', 'm'), 'Πάνος');
  check('"μου" is not a name', el.newName('μου', 'm'), 'μου');
  check('rejected', K.addSentence(ioanna, 'Εγώ', 'son', 'Λίλιαν').error, 'use-name');

  // Words around the gaps.
  check('Greek order', el.frame('f', 'm').order.join(), 'who,relation,of');
  check('Greek articles', `${el.frame('f', 'm').who[0]} ${el.frame('f', 'm').of[0]}`, 'Η του');
  check('unknown genders', `${el.frame(null, null).who[0]} ${el.frame(null, null).of[0]}`, 'Ο/η του/της');
  ['no-name', 'use-name', 'no-relation', 'no-gender', 'same-person', 'gender', 'known', 'too-many-parents', 'conflict']
    .forEach((error) => {
      const result = { error, person: { name: 'Μαρία', gender: 'f' } };
      check(`Greek message for ${error}`, el.error(result, 'brother') !== el.error({ error: '?' }), true);
    });

  failures.slice(0, 30).forEach((f) => print('FAIL ' + f));
  print(`languages: ${passed} passed, ${failures.length} failed`);
  if (failures.length) throw new Error('Language tests failed');
})();
