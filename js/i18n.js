/*
 * Everything that depends on the language: wording, word order, family words and
 * the way names change. No screen code lives here.
 *
 * Each language provides the same properties; see `en` for what they mean.
 */
(function (global) {
  'use strict';

  const K = global.Kinship;

  /* ---------------------------------------------------------------- English */

  const en = {
    code: 'en',

    /* Text that appears as it is on the page. */
    ui: {
      title: 'Family Finder',
      tagline: 'Find out what everyone in your family is called!',
      tellHeading: '1. Tell me about your family',
      namePlaceholder: 'name',
      whoLabel: 'Who?',
      ofLabel: 'Whose?',
      relationLabel: 'What are they?',
      choose: 'choose…',
      girl: '👧 Girl/woman',
      boy: '👦 Boy/man',
      add: 'Add',
      treeHeading: '2. Your family tree',
      blood: 'blood relatives',
      married: 'married',
      treeHint: 'Add your mom or dad and watch your tree grow!',
      edit: 'Edit',
      compareHeading: '3. Pick any two people',
      swap: 'Reverse the names',
      clear: 'Clear the names',
      reset: 'Start over',
      confirmReset: 'Forget this family and start again?',
      pickDifferent: 'Pick two different people.',
    },

    /*
     * How the fill-the-gaps sentence reads: the order of the three gaps, and
     * the words [before, after] each one. Genders may be unknown (null).
     */
    frame: () => ({
      order: ['who', 'of', 'relation'],
      who: ['', 'is'],
      of: ['', "'s"],
      relation: ['', ''],
    }),

    /* One of the eight relations that can be chosen. */
    relation: (key) => key,

    /* The single word for a result of Kinship.relate, or null if there is none. */
    word: (found) => found.term,

    /* Spells out a relationship that has no single word. */
    chain: (found) => found.steps.map((s) => s.relation).join("'s "),

    /* "who is of's word", as [before the word, the word, after it]. */
    statement: (who, word, of) => [`${who.name} is ${of.name}'s `, word, ''],

    /* A person's name as written in the second gap. */
    owner: (person) => person.name,

    /* The known person meant by what was typed in the second gap. */
    findOwner: (family, typed) => K.findByName(family, typed),

    /* The name to remember for someone new typed in the second gap. */
    newName: (typed) => typed,

    genderQuestion: (name) => `${name} is new to me. ${name} is a…`,
    notRelated: (a, b) => `I don't know yet how ${a.name} and ${b.name} are related.`,
    eye: (person) => `Looking from ${person.name}'s side`,
    remove: (text) => `Remove: ${text}`,

    /* The message for a result of Kinship.addSentence that failed. */
    error({ error, person }, relation) {
      const name = person?.name;
      const messages = {
        'no-name': 'Fill in both names first.',
        'use-name': 'Type the name instead of "me" or "my".',
        'no-relation': 'Choose from the list: mom, dad, sister…',
        'no-gender': `Is ${name} a girl or a boy? Tap one.`,
        'same-person': 'Choose two different people.',
        'gender': `You told me ${name} is a ${person?.gender === 'f' ? 'girl/woman' : 'boy/man'}, so they can't be a ${relation}. If this is someone else with the same name, add a letter, like "${name} B".`,
        'known': 'You already told me that!',
        'too-many-parents': "That would give someone more than two parents. I can't handle half or step brothers and sisters yet.",
        'conflict': "That doesn't fit with what you told me before. Check your family tree below.",
      };
      return messages[error] || 'Something went wrong. Please try again.';
    },
  };

  /* ------------------------------------------------------------------ Greek */

  /* The eight basic relations: [nominative, genitive]. */
  const BASIC = {
    mom: ['μαμά', 'μαμάς'],
    dad: ['μπαμπάς', 'μπαμπά'],
    sister: ['αδερφή', 'αδερφής'],
    brother: ['αδερφός', 'αδερφού'],
    wife: ['γυναίκα', 'γυναίκας'],
    husband: ['άντρας', 'άντρα'],
    daughter: ['κόρη', 'κόρης'],
    son: ['γιος', 'γιου'],
  };

  /* Greek words for the relationship names used by kinship.js. */
  const WORDS = {
    'grandma': 'γιαγιά',
    'grandpa': 'παππούς',
    'granddaughter': 'εγγονή',
    'grandson': 'εγγονός',
    'aunt': 'θεία',
    'uncle': 'θείος',
    'niece': 'ανιψιά',
    'nephew': 'ανιψιός',
    'great-grandma': 'προγιαγιά',
    'great-grandpa': 'προπάππους',
    'great-granddaughter': 'δισέγγονη',
    'great-grandson': 'δισέγγονος',
    'great-aunt': 'μεγάλη θεία',
    'great-uncle': 'μεγάλος θείος',
    'great-niece': 'μικρανιψιά',
    'great-nephew': 'μικρανιψιός',
    'mother-in-law': 'πεθερά',
    'father-in-law': 'πεθερός',
    'daughter-in-law': 'νύφη',
    'son-in-law': 'γαμπρός',
    'step-mom': 'μητριά',
    'step-dad': 'πατριός',
    'step-daughter': 'προγονή',
    'step-son': 'προγονός',
  };

  /*
   * Greek has different words for the people English calls sister-in-law or
   * brother-in-law, depending on how they are related.
   */
  function inLaw({ pattern, genders }) {
    const female = genders[genders.length - 1] === 'f';
    // My husband's or wife's brother or sister.
    if (pattern === 'MS') return female ? 'κουνιάδα' : 'κουνιάδος';
    // My brother's wife or sister's husband.
    if (pattern === 'SM') return female ? 'νύφη' : 'γαμπρός';
    // Two men married to sisters, or two women married to brothers. Other
    // combinations have no word of their own.
    const shape = genders.join('');
    if (shape === 'mffm') return 'μπατζανάκης/σύγαμπρος';
    if (shape === 'fmmf') return 'συννυφάδα';
    return null;
  }

  const isGreek = (word) => /\p{Script=Greek}/u.test(word);

  /* Applies a change to each Greek word of a name, keeping CAPITALS capital. */
  function eachWord(name, change) {
    return name.split(' ').map((word) => {
      if (!isGreek(word) || [...word].length < 3) return word;
      const result = change(word);
      const capitals = word === word.toLocaleUpperCase('el');
      return capitals ? result.toLocaleUpperCase('el') : result;
    }).join(' ');
  }

  /* "Ιωάννα" → "Ιωάννας", "Πάνος" → "Πάνου", "Κώστας" → "Κώστα". */
  const genitive = (name, gender) => eachWord(name, (word) => {
    if (gender === 'f') return /([αάηήωώ]|ου|ού)$/i.test(word) ? word + 'ς' : word;
    if (/ός$/i.test(word)) return word.slice(0, -2) + 'ού';
    if (/ος$/i.test(word)) return word.slice(0, -2) + 'ου';
    return /([αάηήέε]|ου|ού)ς$/i.test(word) ? word.slice(0, -1) : word;
  });

  /* The reverse of genitive. A name already in the nominative is unchanged. */
  const nominative = (name, gender) => eachWord(name, (word) => {
    if (gender === 'f') return /([αάηήωώ]|ου|ού)ς$/i.test(word) ? word.slice(0, -1) : word;
    if (/ού$/i.test(word)) return word.slice(0, -2) + 'ός';
    if (/ου$/i.test(word)) return word.slice(0, -2) + 'ος';
    return /[αάηή]$/i.test(word) ? word + 'ς' : word;
  });

  /* "the" before a name: [for a girl or woman, for a boy or man, unknown]. */
  const article = (gender, [f, m, either]) => ({ f, m })[gender] || either;
  const subject = (gender) => article(gender, ['η', 'ο', 'ο/η']);
  const possessor = (gender) => article(gender, ['της', 'του', 'του/της']);
  const capitalise = (text) => text.charAt(0).toLocaleUpperCase('el') + text.slice(1);

  const el = {
    code: 'el',

    ui: {
      title: 'Η οικογένειά μου',
      tagline: 'Μάθε πώς λέγεται ο καθένας στην οικογένειά σου!',
      tellHeading: '1. Πες μου για την οικογένειά σου',
      namePlaceholder: 'όνομα',
      whoLabel: 'Ποιος;',
      ofLabel: 'Ποιανού;',
      relationLabel: 'Τι σχέση έχουν;',
      choose: 'διάλεξε…',
      girl: '👧 Κορίτσι/γυναίκα',
      boy: '👦 Αγόρι/άντρας',
      add: 'Προσθήκη',
      treeHeading: '2. Το οικογενειακό σου δέντρο',
      blood: 'συγγενείς εξ αίματος',
      married: 'παντρεμένοι',
      treeHint: 'Πρόσθεσε τη μαμά ή τον μπαμπά σου και δες το δέντρο σου να μεγαλώνει!',
      edit: 'Επεξεργασία',
      compareHeading: '3. Διάλεξε δύο άτομα',
      swap: 'Αντιστροφή ονομάτων',
      clear: 'Καθαρισμός ονομάτων',
      reset: 'Από την αρχή',
      confirmReset: 'Να ξεχάσω αυτή την οικογένεια και να αρχίσουμε ξανά;',
      pickDifferent: 'Διάλεξε δύο διαφορετικά άτομα.',
    },

    // Greek puts the relation before its owner: "Η Μαρία είναι θεία της Ιωάννας".
    frame: (whoGender, ofGender) => ({
      order: ['who', 'relation', 'of'],
      who: [capitalise(subject(whoGender)), 'είναι'],
      relation: ['', ''],
      of: [possessor(ofGender), ''],
    }),

    relation: (key) => BASIC[key][0],

    word(found) {
      if (!found.term) return null;
      if (/^(sister|brother)-in-law$/.test(found.term)) return inLaw(found);
      if (found.term === 'cousin') {
        return found.genders[found.genders.length - 1] === 'f' ? 'ξαδέρφη' : 'ξάδερφος';
      }
      return BASIC[found.term]?.[0] || WORDS[found.term];
    },

    // Read from the far end: "γυναίκα του γιου της αδερφής της μαμάς".
    chain(found) {
      const [last, ...earlier] = [...found.steps].reverse().map((s) => s.relation);
      return [
        BASIC[last][0],
        ...earlier.map((key) => `${possessor(K.RELATIONS[key].gender)} ${BASIC[key][1]}`),
      ].join(' ');
    },

    statement: (who, word, of) => [
      `${capitalise(subject(who.gender))} ${who.name} είναι `,
      word,
      ` ${possessor(of.gender)} ${genitive(of.name, of.gender)}`,
    ],

    owner: (person) => genitive(person.name, person.gender),

    // Both "Ιωάννα" and "Ιωάννας" find Ιωάννα.
    findOwner(family, typed) {
      const wanted = K.fold(typed);
      return K.findByName(family, typed) || family.people.find(
        (p) => K.fold(genitive(p.name, p.gender)) === wanted
      );
    },

    newName: (typed, gender) => (K.isNotName(typed) ? typed : nominative(typed, gender)),

    genderQuestion: (name) => `Νέο όνομα: «${name}». Είναι…`,
    notRelated: (a, b) =>
      `Δεν ξέρω ακόμα τι σχέση έχουν ${subject(a.gender)} ${a.name} και ${subject(b.gender)} ${b.name}.`,
    eye: (person) => `Από την πλευρά ${possessor(person.gender)} ${genitive(person.name, person.gender)}`,
    remove: (text) => `Διαγραφή: ${text}`,

    error({ error, person }, relation) {
      const name = person?.name;
      const messages = {
        'no-name': 'Γράψε πρώτα και τα δύο ονόματα.',
        'use-name': 'Γράψε το όνομα αντί για «εγώ» ή «μου».',
        'no-relation': 'Διάλεξε από τη λίστα: μαμά, μπαμπάς, αδερφή…',
        'no-gender': `«${name}»: κορίτσι ή αγόρι; Πάτησε ένα.`,
        'same-person': 'Διάλεξε δύο διαφορετικά άτομα.',
        'gender': person && relation
          ? `Μου είπες ότι ${subject(person.gender)} ${name} είναι ${person.gender === 'f' ? 'κορίτσι/γυναίκα' : 'αγόρι/άντρας'}, άρα δεν μπορεί να είναι ${BASIC[relation][0]}. Αν είναι άλλο άτομο με το ίδιο όνομα, πρόσθεσε ένα γράμμα, π.χ. «${name} Β».`
          : null,
        'known': 'Μου το έχεις ήδη πει!',
        'too-many-parents': 'Έτσι κάποιος θα είχε πάνω από δύο γονείς. Δεν ξέρω ακόμα από ετεροθαλή ή θετά αδέρφια.',
        'conflict': 'Αυτό δεν ταιριάζει με όσα μου είπες πριν. Δες το οικογενειακό σου δέντρο πιο κάτω.',
      };
      return messages[error] || 'Κάτι πήγε στραβά. Δοκίμασε ξανά.';
    },
  };

  global.I18n = { languages: { en, el }, genitive, nominative };
})(globalThis);
