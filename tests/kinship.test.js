/* Run with: ./tests/run.sh   (kinship.js must be loaded first) */
const K = globalThis.Kinship;
let passed = 0;
const failures = [];

function check(label, actual, expected) {
  if (actual === expected) passed += 1;
  else failures.push(`${label}: expected ${expected}, got ${actual}`);
}

function startWith(name, gender) {
  return { people: [{ id: 'p1', name, gender }], facts: [] };
}

/* facts are [who, relation, of] using names */
function build(name, gender, facts) {
  return facts.reduce((family, [who, relation, of]) => {
    const result = K.addFact(family, who, relation, K.findByName(family, of).id);
    if (result.error) throw new Error(`${who} ${relation} ${of}: ${result.error}`);
    return result.family;
  }, startWith(name, gender));
}

const id = (family, name) => K.findByName(family, name).id;

/* Checks what `b` is to `a`, and what `a` is to `b`. */
function pair(family, a, b, bToA, aToB) {
  check(`${b} for ${a}`, K.relate(family, id(family, a), id(family, b))?.term, bToA);
  check(`${a} for ${b}`, K.relate(family, id(family, b), id(family, a))?.term, aToB);
}

function rejects(label, family, who, relation, of, error) {
  check(label, K.addFact(family, who, relation, id(family, of)).error, error);
}

// The two examples from the brief.
const ioanna = build('Ioanna', 'f', [
  ['Lillian', 'mom', 'Ioanna'],
  ['Maria', 'sister', 'Lillian'],
]);
pair(ioanna, 'Ioanna', 'Maria', 'aunt', 'niece');

const panos = build('Panos', 'm', [
  ['Lillian', 'wife', 'Panos'],
  ['Konstantinos', 'brother', 'Lillian'],
]);
pair(panos, 'Panos', 'Konstantinos', 'brother-in-law', 'brother-in-law');

// A larger family.
const big = build('Alex', 'm', [
  ['Eva', 'mom', 'Alex'],
  ['Nick', 'dad', 'Alex'],
  ['Zoe', 'sister', 'Alex'],
  ['Rose', 'mom', 'Eva'],
  ['Ruth', 'mom', 'Rose'],
  ['Dora', 'sister', 'Rose'],
  ['Tom', 'brother', 'Eva'],
  ['Kate', 'wife', 'Tom'],
  ['Leo', 'son', 'Tom'],
  ['Mia', 'wife', 'Alex'],
  ['Sam', 'son', 'Alex'],
  ['Ben', 'son', 'Sam'],
  ['Ann', 'daughter', 'Ben'],
  ['Olga', 'mom', 'Mia'],
  ['Ivy', 'sister', 'Mia'],
  ['Max', 'husband', 'Ivy'],
  ['Pia', 'daughter', 'Ivy'],
  ['Lia', 'daughter', 'Zoe'],
]);
pair(big, 'Alex', 'Eva', 'mom', 'son');
pair(big, 'Alex', 'Zoe', 'sister', 'brother');
pair(big, 'Alex', 'Mia', 'wife', 'husband');
pair(big, 'Alex', 'Rose', 'grandma', 'grandson');
pair(big, 'Alex', 'Ruth', 'great-grandma', 'great-grandson');
pair(big, 'Alex', 'Dora', 'great-aunt', 'great-nephew');
pair(big, 'Alex', 'Tom', 'uncle', 'nephew');
pair(big, 'Alex', 'Kate', 'aunt', 'nephew');
pair(big, 'Alex', 'Leo', 'cousin', 'cousin');
pair(big, 'Alex', 'Olga', 'mother-in-law', 'son-in-law');
pair(big, 'Alex', 'Ivy', 'sister-in-law', 'brother-in-law');
pair(big, 'Alex', 'Max', 'brother-in-law', 'brother-in-law');
pair(big, 'Alex', 'Pia', 'niece', 'uncle');
pair(big, 'Alex', 'Lia', 'niece', 'uncle');
pair(big, 'Mia', 'Eva', 'mother-in-law', 'daughter-in-law');
pair(big, 'Zoe', 'Mia', 'sister-in-law', 'sister-in-law');
pair(big, 'Eva', 'Ben', 'great-grandson', 'great-grandma');

// Facts that follow from other facts.
pair(big, 'Zoe', 'Eva', 'mom', 'daughter');
pair(big, 'Tom', 'Rose', 'mom', 'son');
const twins = build('Ola', 'f', [['Gina', 'mom', 'Ola'], ['Finn', 'son', 'Gina']]);
pair(twins, 'Ola', 'Finn', 'brother', 'sister');

// A parent's husband or wife is the other parent, in whichever order it is told.
const reported = build('Panos', 'm', [
  ['Ioanna', 'daughter', 'Panos'],
  ['Lillian', 'wife', 'Panos'],
]);
pair(reported, 'Ioanna', 'Lillian', 'mom', 'daughter');
const wifeFirst = build('Panos', 'm', [
  ['Lillian', 'wife', 'Panos'],
  ['Ioanna', 'daughter', 'Panos'],
]);
pair(wifeFirst, 'Ioanna', 'Lillian', 'mom', 'daughter');

const grandparents = build('Kim', 'f', [
  ['Jo', 'mom', 'Kim'],
  ['Gran', 'mom', 'Jo'],
  ['Gramps', 'husband', 'Gran'],
]);
pair(grandparents, 'Kim', 'Gramps', 'grandpa', 'granddaughter');

// Each partner's children belong to both, so they are brother and sister.
const both = build('Panos', 'm', [
  ['Ioanna', 'daughter', 'Panos'],
  ['Lillian', 'wife', 'Panos'],
  ['Nick', 'son', 'Lillian'],
]);
pair(both, 'Ioanna', 'Nick', 'brother', 'sister');
pair(both, 'Nick', 'Panos', 'dad', 'son');

// Once the real mom is known, dad's wife is a step-mom, even if told later.
const remarried = build('Panos', 'm', [
  ['Ioanna', 'daughter', 'Panos'],
  ['Lillian', 'wife', 'Panos'],
  ['Maria', 'mom', 'Ioanna'],
]);
pair(remarried, 'Ioanna', 'Maria', 'mom', 'daughter');
pair(remarried, 'Ioanna', 'Lillian', 'step-mom', 'step-daughter');

// No guess when a child already has a parent outside the couple.
const blended = build('Panos', 'm', [
  ['Ioanna', 'daughter', 'Panos'],
  ['Nick', 'son', 'Panos'],
  ['Lillian', 'wife', 'Panos'],
]);
pair(blended, 'Nick', 'Lillian', 'mom', 'son');
const twoHomes = build('Nick', 'm', [
  ['Lillian', 'mom', 'Nick'],
  ['Carl', 'dad', 'Nick'],
  ['Panos', 'husband', 'Lillian'],
  ['Ioanna', 'daughter', 'Panos'],
]);
pair(twoHomes, 'Nick', 'Panos', 'step-dad', 'step-son');
pair(twoHomes, 'Ioanna', 'Lillian', 'step-mom', 'step-daughter');

// No guess when there is more than one wife to choose from.
const twoWives = build('Al', 'm', [
  ['Kim', 'daughter', 'Al'],
  ['Bea', 'wife', 'Al'],
  ['Cat', 'wife', 'Al'],
]);
pair(twoWives, 'Kim', 'Bea', 'step-mom', 'step-daughter');

// No single word: a chain is returned instead.
const far = build('Alex', 'm', [
  ['Eva', 'mom', 'Alex'],
  ['Tom', 'brother', 'Eva'],
  ['Leo', 'son', 'Tom'],
  ['Una', 'wife', 'Leo'],
]);
const chained = K.relate(far, id(far, 'Alex'), id(far, 'Una'));
check('no single word', chained.term, null);
check('chain', chained.steps.map((s) => s.relation).join(' '), 'mom brother son wife');

// Things that cannot be true.
rejects('self', ioanna, 'Ioanna', 'sister', 'Ioanna', 'same-person');
rejects('"me" is not a name', ioanna, 'me', 'sister', 'Ioanna', 'use-name');
rejects('gender', ioanna, 'Maria', 'brother', 'Ioanna', 'gender');
rejects('repeat', ioanna, 'maria', 'sister', 'Lillian', 'known');
rejects('blank', ioanna, '   ', 'sister', 'Lillian', 'no-name');
rejects('no relation', ioanna, 'Nora', undefined, 'Lillian', 'no-relation');
rejects('mom and sister', ioanna, 'Lillian', 'sister', 'Ioanna', 'conflict');
rejects('loop', ioanna, 'Ioanna', 'mom', 'Lillian', 'conflict');
rejects('own ancestor', big, 'Alex', 'dad', 'Ruth', 'conflict');
rejects('three parents', big, 'Gus', 'dad', 'Alex', 'too-many-parents');
check('rejected fact changes nothing', ioanna.facts.length, 2);

// Sentences typed as two names.
const solo = startWith('Ioanna', 'f');
const typed = K.addSentence(solo, 'Ioanna', 'daughter', ' Panos ', 'm').family;
pair(typed, 'Ioanna', 'Panos', 'dad', 'daughter');
const mine = K.addSentence(typed, 'Lillian', 'wife', 'panos').family;
check('known name reused', mine.people.length, 3);
check('"my" typed', K.addSentence(solo, 'Lillian', 'mom', 'My', 'f').error, 'use-name');
const first = K.addSentence(K.emptyFamily(), 'Lillian', 'mom', 'Ioanna', 'f').family;
check('very first sentence', first.people.map((p) => p.name).join(), 'Ioanna,Lillian');
pair(first, 'Ioanna', 'Lillian', 'mom', 'daughter');
check('removing everything', K.removeFact(first, 0).people.length, 0);
check('lone person from an old save', K.tidy({ meId: 'p1', ...solo }).people.length, 0);
const strangers = K.addSentence(solo, 'Maria', 'sister', 'Lillian', 'f').family;
check('two new people', strangers.people.length, 3);
check('not yet connected', K.relate(strangers, 'p1', id(strangers, 'Maria')), null);
const sentenceError = (...args) => K.addSentence(solo, ...args).error;
check('needs girl or boy', sentenceError('Ioanna', 'daughter', 'Panos'), 'no-gender');
check('first gap empty', sentenceError('', 'mom', 'Ioanna'), 'no-name');
check('second gap empty', sentenceError('Lillian', 'mom', '  '), 'no-name');
check('nothing chosen', sentenceError('Lillian', '', 'Ioanna'), 'no-relation');
check('same new name', sentenceError('Bo', 'brother', 'bo', 'm'), 'same-person');
check('wrong gender', sentenceError('Ioanna', 'son', 'Panos', 'm'), 'gender');
check('failed sentence adds nobody', solo.people.length, 1);

// Removing facts.
const fewer = K.removeFact(ioanna, 1);
check('unused person forgotten', fewer.people.length, 2);
const apart = K.removeFact(ioanna, 0);
check('first person forgotten too', K.findByName(apart, 'Ioanna'), undefined);

failures.forEach((f) => print('FAIL ' + f));
print(`${passed} passed, ${failures.length} failed`);
if (failures.length) throw new Error('Tests failed');
