// The two TextMate grammars, as data. `npm run grammars` writes them to syntaxes/.
//
// Every word list below was copied out of the Rattle repository at commit
// 3237c1496bb7566637d2bacf51c67d8c984d4e56. NOTES.md says which file each one comes from.
const re = String.raw;

// ---------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------

/** rattle/compiler/syntax/src/keyword.rt: the 56 entries of KEYWORDS, by what they do. */
export const rattleKeywords = {
  control: ['await', 'break', 'continue', 'do', 'else', 'for', 'if', 'in', 'loop', 'match', 'return', 'while'],
  declaration: ['const', 'dyn', 'enum', 'fn', 'impl', 'let', 'mod', 'static', 'struct', 'trait', 'type'],
  modifier: ['async', 'extern', 'final', 'move', 'mut', 'pub', 'ref', 'unsafe'],
  other: ['as', 'crate', 'super', 'use', 'where'],
  language: ['self', 'Self', '_'],
  constant: ['false', 'true'],
  contract: ['ensures', 'ghost', 'requires'],
  /** TokenKind::Reserved: "A keyword that the language doesn't use yet." */
  reserved: [
    'abstract', 'become', 'box', 'gen', 'macro', 'override', 'priv', 'try', 'typeof', 'unsized',
    'virtual', 'yield',
  ],
};

/** Lookahead.antt, `at_clause`: names that open a clause only where a clause may stand. */
export const rattleClauseWords = ['always', 'canceled', 'panics_only_if', 'spec', 'total_if'];

/** The primitive types that rattle/library and rattle/compiler use. */
export const rattlePrimitives = [
  'bool', 'char', 'str', 'f32', 'f64',
  'i8', 'i16', 'i32', 'i64', 'i128', 'isize',
  'u8', 'u16', 'u32', 'u64', 'u128', 'usize',
];

/** The macro fragment kinds that the repository's `macro_rules!` use. */
export const rattleFragments = [
  'block', 'expr', 'ident', 'item', 'lifetime', 'literal', 'meta', 'pat', 'path', 'stmt', 'tt',
  'ty', 'vis',
];

/** Hints.antt, `at_mark`: the attributes that say what a function may do. */
export const rattleMarks = ['never_panics', 'partial', 'total', 'unconfined'];

/** antt/docs/elaborator/s2-lexing-layout-mixfix.md, section 2.1: "reserved words". */
export const anttReserved = {
  control: ['do', 'elim', 'in', 'let', 'unfold'],
  declaration: [
    'data', 'infix', 'infixl', 'infixr', 'mod', 'module', 'mutual', 'record', 'ruleset',
    'unfolding', 'where',
  ],
  modifier: ['abbrev', 'axiom', 'pub', 'unfoldable'],
  import: ['as', 'open', 'package', 'use'],
  kan: ['coe', 'com', 'fcoe', 'hcom', 'tcoe'],
  universe: ['Type'],
  cubical: ['𝔽', '𝕀'],
  lambda: ['λ'],
  /** "`deriving`, which no form uses" */
  unused: ['deriving'],
  placeholder: ['_'],
  sign: ['→', '×', ':', '=', '↦', '|', '..'],
  bracket: ['[', ']'],
};

/** antt/docs/primer-language.md, section 4.1: tactics, which are names of `Prim` and not reserved. */
export const anttTactics = [
  'assumption', 'cc', 'first_of', 'grind', 'grind_qf', 'grw', 'hlevel', 'omega', 'reify', 'rw',
  'rw⁻¹', 'search', 'simp',
];

/** Longest first, so that no word hides a longer one. */
const any = (words) =>
  [...words]
    .sort((a, b) => b.length - a.length || (a < b ? -1 : 1))
    .map((it) => it.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');

// ---------------------------------------------------------------------------------------------
// AnTT
// ---------------------------------------------------------------------------------------------

// "a name is a maximal run of characters that are not whitespace and not one of
// ( ) { } ⦃ ⦄ . ; , @ " « »". So `n+n`, `find-given` and `[]` are names, and `\b` is of no use.
const ch = re`[^\s"(),.;@{}«»⦃⦄]`;
// A word starts here, and is no projection's name: nothing stands before it, or a delimiter but a dot.
const start = re`(?<![^\s"(),;@{}»⦃⦄])`;
// A word ends here, and is not the first segment of a qualified name such as `data.x`.
const end = re`(?!${ch}|\.[^\s"(),.;@{}»⦃⦄])`;

const numeral = re`(?:0x[0-9a-fA-F]+(?:_[0-9a-fA-F]+)*|0o[0-7]+(?:_[0-7]+)*|0b[01]+(?:_[01]+)*|[0-9]+(?:_[0-9]+)*)`;
const escapedName = re`«${ch}+»`;
const reservedWord = any(Object.values(anttReserved).flat());
// The groups are atomic, so that a shorter piece of a name is never tried.
const name = re`(?>${escapedName}|(?!(?:${reservedWord}|${numeral})${end})(?!--|\?)${ch}+)`;
const path = re`(?>[^\s"(),;@{}⦃⦄]+)`;
const marks = re`(?:(?:instance|pattern|unfoldable|abbrev|axiom|pub)\s+)*`;
// What follows the names of a signature: perhaps its level parameters, and then a colon.
const colon = re`(?=(?:\s*\{[^{}]*\}\s*|\s+):${end})`;

const word = (words, scope) => ({ name: scope, match: `${start}(?:${any(words)})${end}` });
const markPatterns = { patterns: [{ name: 'storage.modifier.antt', match: re`\S+` }] };

export const antt = {
  name: 'AnTT',
  scopeName: 'source.antt',
  patterns: [
    { include: '#comments' },
    { include: '#holes' },
    { include: '#braces' },
    { include: '#literals' },
    { include: '#imports' },
    { include: '#declarations' },
    { include: '#keywords' },
    { include: '#names' },
    { include: '#punctuation' },
  ],
  repository: {
    comments: {
      patterns: [
        { include: '#block-comment' },
        {
          // `a--b` is a name. After a dot, unlike a word, a comment may start.
          name: 'comment.line.double-dash.antt',
          match: re`(?<![^\s"(),.;@{}»⦃⦄])(--).*$`,
          captures: { 1: { name: 'punctuation.definition.comment.antt' } },
        },
      ],
    },
    'block-comment': {
      name: 'comment.block.antt',
      begin: re`\{-`,
      end: re`-\}`,
      beginCaptures: { 0: { name: 'punctuation.definition.comment.begin.antt' } },
      endCaptures: { 0: { name: 'punctuation.definition.comment.end.antt' } },
      patterns: [{ include: '#block-comment' }],
    },
    holes: {
      patterns: [
        {
          // `use M.{!}` brings the name `!`, and is no hole.
          begin: re`(?<!\.)\{!`,
          end: re`!?\}`,
          beginCaptures: { 0: { name: 'invalid.unimplemented.hole.antt' } },
          endCaptures: { 0: { name: 'invalid.unimplemented.hole.antt' } },
          patterns: [{ include: '$self' }],
        },
        { name: 'invalid.unimplemented.hole.antt', match: re`${start}\?${ch}*` },
      ],
    },
    // Pairing the braces lets the Rattle grammar find the one that closes a clause.
    braces: {
      begin: re`\{`,
      end: re`\}`,
      beginCaptures: { 0: { name: 'punctuation.section.braces.begin.antt' } },
      endCaptures: { 0: { name: 'punctuation.section.braces.end.antt' } },
      patterns: [{ include: '$self' }],
    },
    literals: {
      patterns: [
        {
          name: 'constant.numeric.byte.antt',
          match: re`${start}b'(?:\\x[0-9a-fA-F]{2}|\\[\\"'nrt0]|[ -&(-\[\]-~])'(?!${ch})`,
        },
        {
          // A text ends on its line.
          name: 'string.quoted.double.antt',
          match: re`(")((?:[^"\\]|\\.)*)(")`,
          captures: {
            1: { name: 'punctuation.definition.string.begin.antt' },
            2: {
              patterns: [
                {
                  name: 'constant.character.escape.antt',
                  match: re`\\(?:[\\"'nrt0]|x[0-7][0-9a-fA-F]|u\{[0-9a-fA-F]{1,6}\})`,
                },
              ],
            },
            3: { name: 'punctuation.definition.string.end.antt' },
          },
        },
        { name: 'constant.numeric.antt', match: `${start}${numeral}${end}` },
      ],
    },
    imports: {
      patterns: [
        {
          // `from` is a word only first in its line or block, and with a `use` after its path.
          match: re`(?:^|(?<=\{))\s*((?:(?:unfoldable|pub)\s+)*)(from)\s+(${path})(?=(?:\s(?!--)[^:=;"]*)?\suse${end})`,
          captures: {
            1: markPatterns,
            2: { name: 'keyword.control.import.antt' },
            3: { name: 'entity.name.namespace.antt' },
          },
        },
        {
          match: re`(?:^|(?<=\{))\s*((?:(?:unfoldable|pub)\s+)*)(use)\s+(${path})`,
          captures: {
            1: markPatterns,
            2: { name: 'keyword.control.import.antt' },
            3: { name: 'entity.name.namespace.antt' },
          },
        },
      ],
    },
    declarations: {
      patterns: [
        {
          match: re`${start}(data)\s+(${name})`,
          captures: {
            1: { name: 'storage.type.antt' },
            2: { name: 'entity.name.type.antt' },
          },
        },
        {
          // Not `record r { f = a }`, which is the value `r` with another `f`.
          match: re`^\s*((?:pub\s+)?)(record)\s+(${name})(?!\s*\{\s*(?:$|${name}\s+=\s))`,
          captures: {
            1: markPatterns,
            2: { name: 'storage.type.antt' },
            3: { name: 'entity.name.type.antt' },
          },
        },
        {
          match: re`${start}(mod|module)\s+(?:(_)${end}|(${path}))`,
          captures: {
            1: { name: 'storage.type.antt' },
            2: { name: 'variable.language.placeholder.antt' },
            3: { name: 'entity.name.namespace.antt' },
          },
        },
        {
          match: re`^\s*((?:pub\s+)?)(ruleset|instances)\s+(${name})(?=\s+=\s)`,
          captures: {
            1: markPatterns,
            2: { name: 'storage.type.antt' },
            3: { name: 'entity.name.function.ruleset.antt' },
          },
        },
        {
          match: re`${start}(let)\s+(?:(instance)\s+)?(${name})(?=\s+[:=]${end})`,
          captures: {
            1: { name: 'keyword.control.antt' },
            2: { name: 'storage.modifier.antt' },
            3: { name: 'variable.other.definition.antt' },
          },
        },
        {
          // A signature: `f {ℓ} : T`, `◌+◌ : T`, `true false : Bool`, also of a field or a constructor.
          match: re`^\s*(${marks})(${name}(?:\s+${name})*)${colon}`,
          captures: {
            1: markPatterns,
            2: { patterns: [{ name: 'entity.name.function.antt', match: re`\S+` }] },
          },
        },
      ],
    },
    keywords: {
      patterns: [
        word(anttReserved.control, 'keyword.control.antt'),
        word(anttReserved.import, 'keyword.control.import.antt'),
        // `package.M.x`
        { name: 'keyword.control.import.antt', match: re`${start}package(?=\.)` },
        word(anttReserved.declaration, 'storage.type.antt'),
        word(anttReserved.modifier, 'storage.modifier.antt'),
        word(anttReserved.kan, 'keyword.other.kan.antt'),
        word(anttReserved.universe, 'support.type.universe.antt'),
        word(anttReserved.cubical, 'support.type.cubical.antt'),
        word(anttReserved.lambda, 'keyword.other.lambda.antt'),
        word(anttReserved.unused, 'invalid.illegal.reserved.antt'),
        word(anttReserved.placeholder, 'variable.language.placeholder.antt'),
        word(anttReserved.sign, 'keyword.operator.antt'),
        word(anttReserved.bracket, 'punctuation.section.brackets.antt'),
        word(anttTactics, 'support.function.tactic.antt'),
      ],
    },
    names: {
      patterns: [
        { name: 'variable.other.escaped.antt', match: escapedName },
        {
          // An operator's name, or a part of one: no letter, digit, `_` or `'`.
          name: 'keyword.operator.symbol.antt',
          match: re`${start}(?:(?!!\})[^\w\s'"(),.;@{}«»⦃⦄])+${end}`,
        },
        {
          // "Types are UpperCamel, and so is a module". It is a convention, which nothing enforces.
          name: 'entity.name.type.antt',
          match: re`(?<![^\s"(),.;@{}»⦃⦄])[A-Zℕℤℚℝ]${ch}*`,
        },
      ],
    },
    punctuation: {
      patterns: [
        { name: 'punctuation.separator.antt', match: '[,;]' },
        { name: 'punctuation.section.parens.antt', match: '[()]' },
        { name: 'punctuation.section.braces.instance.antt', match: '[⦃⦄]' },
      ],
    },
  },
};

// ---------------------------------------------------------------------------------------------
// Rattle
// ---------------------------------------------------------------------------------------------

// The lexer's WORD_BYTES are ASCII letters, digits and `_`. A Rattle name holds no hyphen.
const id = re`(?:r#)?[A-Za-z_][A-Za-z0-9_]*`;
const plain = (words, scope) => ({ name: scope, match: re`(?<!\$)\b(?:${any(words)})\b` });
// Between a clause's word and its brace only a comment may stand.
const beforeBrace = re`(?=\s*(?:\{|/\*|//|$))`;
const afterClause = re`(?<=\})|(?=[^\s{/])`;
const suffix = re`([iu](?:8|16|32|64|128|size)|f32|f64)`;
const clauseBody = [{ include: '#comments' }, { include: '#antt-block' }];

export const rattle = {
  name: 'Rattle',
  scopeName: 'source.rattle',
  patterns: [
    { include: '#comments' },
    { include: '#attributes' },
    { include: '#contracts' },
    { include: '#literals' },
    { include: '#macros' },
    { include: '#declarations' },
    { include: '#contextual' },
    { include: '#lifetimes' },
    { include: '#keywords' },
    { include: '#names' },
    { include: '#operators' },
    { include: '#punctuation' },
  ],
  repository: {
    comments: {
      patterns: [
        { name: 'comment.line.documentation.rattle', match: re`(?://!|///(?!/)).*$` },
        { name: 'comment.line.double-slash.rattle', match: re`//.*$` },
        {
          name: 'comment.block.documentation.rattle',
          begin: re`/\*(?:!|\*(?![*/]))`,
          end: re`\*/`,
          patterns: [{ include: '#nested-comment' }],
        },
        { include: '#nested-comment' },
      ],
    },
    'nested-comment': {
      name: 'comment.block.rattle',
      begin: re`/\*`,
      end: re`\*/`,
      patterns: [{ include: '#nested-comment' }],
    },
    attributes: {
      name: 'meta.attribute.rattle',
      begin: re`#!?\[`,
      end: re`\]`,
      beginCaptures: { 0: { name: 'punctuation.definition.attribute.begin.rattle' } },
      endCaptures: { 0: { name: 'punctuation.definition.attribute.end.rattle' } },
      patterns: [
        {
          match: re`\G\s*(unsafe)\s*\(\s*(${id})`,
          captures: {
            1: { name: 'storage.modifier.rattle' },
            2: { name: 'entity.other.attribute-name.rattle' },
          },
        },
        {
          match: re`\G\s*(${any(rattleMarks)})\b`,
          captures: { 1: { name: 'entity.other.attribute-name.contract.rattle' } },
        },
        {
          match: re`\G\s*(${id}(?:::${id})*)`,
          captures: { 1: { name: 'entity.other.attribute-name.rattle' } },
        },
        { include: '#attribute-brackets' },
        { include: '#attribute-arguments' },
      ],
    },
    'attribute-brackets': {
      begin: re`\[`,
      end: re`\]`,
      patterns: [{ include: '#attribute-brackets' }, { include: '#attribute-arguments' }],
    },
    'attribute-arguments': {
      patterns: [
        { include: '#comments' },
        { include: '#literals' },
        { include: '#macros' },
        { include: '#lifetimes' },
        { include: '#keywords' },
        { include: '#names' },
        { include: '#operators' },
        { include: '#punctuation' },
      ],
    },
    contracts: {
      patterns: [
        {
          name: 'meta.clause.rattle',
          begin: re`(?<![$.])\b(requires|ensures)\b(?:\s*(\*))?(?:\s+(${id})${beforeBrace})?`,
          end: afterClause,
          beginCaptures: {
            1: { name: 'keyword.other.contract.rattle' },
            2: { name: 'keyword.operator.contract.rattle' },
            3: { name: 'entity.name.label.clause.rattle' },
          },
          patterns: clauseBody,
        },
        {
          // These are ordinary names elsewhere, so they count only where a clause can begin: first
          // on a line, or behind a closure's bars, a closing bracket or another clause.
          name: 'meta.clause.rattle',
          begin: re`(?:^\s*|(?<=[|)}>])\s+)(${any(rattleClauseWords)})\b(?:\s+(${id}))?(?=\s*(?:\{|/\*))`,
          end: afterClause,
          beginCaptures: {
            1: { name: 'keyword.other.contract.rattle' },
            2: { name: 'entity.name.label.clause.rattle' },
          },
          patterns: clauseBody,
        },
        {
          // `for "x86-64-v3" { body }` gives an `asm fn` its code.
          name: 'meta.clause.rattle',
          begin: re`\b(for)\s+("[^"]*")(?=\s*\{)`,
          end: afterClause,
          beginCaptures: {
            1: { name: 'keyword.other.contract.rattle' },
            2: { name: 'string.quoted.double.rattle' },
          },
          patterns: clauseBody,
        },
        {
          // `ghost { use .. };`, `ghost limit: { ℕ }`, `ghost Value = { ℕ };`, `ghost x: { T } = { v };`
          name: 'meta.ghost.rattle',
          begin: re`(?<![$.])\b(ghost)\b(?:\s+(${id}))?`,
          end: re`(?<=\})(?!\s*=)|(?=[^\s{/:=])`,
          beginCaptures: {
            1: { name: 'keyword.other.contract.rattle' },
            2: { name: 'variable.other.ghost.rattle' },
          },
          patterns: [
            { include: '#comments' },
            { name: 'keyword.operator.rattle', match: '[:=]' },
            { include: '#antt-block' },
          ],
        },
        {
          name: 'meta.prove.rattle',
          begin: re`\b(prove!)(?=\s*\{)`,
          end: re`(?<=\})`,
          beginCaptures: { 1: { name: 'keyword.other.contract.rattle' } },
          patterns: [{ include: '#antt-block' }],
        },
      ],
    },
    'antt-block': {
      begin: re`\{`,
      end: re`\}`,
      beginCaptures: { 0: { name: 'punctuation.section.embedded.begin.rattle' } },
      endCaptures: { 0: { name: 'punctuation.section.embedded.end.rattle' } },
      contentName: 'meta.embedded.block.antt',
      patterns: [
        // In a macro's rules a clause may name the macro's variables.
        { name: 'variable.other.metavariable.rattle', match: re`(?<![^\s(){}])\$(?:r#)?[A-Za-z_]\w*` },
        { include: 'source.antt' },
      ],
    },
    literals: {
      patterns: [
        {
          name: 'string.quoted.double.raw.rattle',
          begin: re`\b(?:br|cr|r)(#*)"`,
          end: re`"\1`,
        },
        {
          name: 'string.quoted.double.rattle',
          begin: re`(?:\b[bc])?"`,
          end: '"',
          patterns: [
            {
              name: 'constant.character.escape.rattle',
              match: re`\\(?:[0nrt\\'"]|x[0-9a-fA-F]{2}|u\{[0-9a-fA-F_]+\}|$)`,
            },
            // Any other escape is an error, but it still takes the next character along.
            { name: 'invalid.illegal.escape.rattle', match: re`\\.` },
          ],
        },
        {
          // `'a'` is a character and `'a` a lifetime.
          name: 'string.quoted.single.rattle',
          match: re`(?:\bb)?'(?:(\\(?:[0nrt\\'"]|x[0-9a-fA-F]{2}|u\{[0-9a-fA-F_]+\}))|[^\\'])'`,
          captures: { 1: { name: 'constant.character.escape.rattle' } },
        },
        {
          name: 'constant.numeric.rattle',
          match: re`\b(?:0x[0-9a-fA-F_]+|0o[0-7_]+|0b[01_]+)${suffix}?\b`,
          captures: { 1: { name: 'support.type.primitive.rattle' } },
        },
        {
          // A tuple's field: `pair.0`, and `pair.0.1`, which holds no float.
          match: re`(?<!\.)(\.)([0-9]+)\b`,
          captures: {
            1: { name: 'punctuation.accessor.rattle' },
            2: { name: 'variable.other.member.rattle' },
          },
        },
        {
          // `1.` is a float unless a dot or a name follows, as in `1..2` and `1.max(2)`.
          name: 'constant.numeric.rattle',
          match: re`\b[0-9][0-9_]*\.(?![.\w])`,
        },
        {
          name: 'constant.numeric.rattle',
          match: re`\b[0-9][0-9_]*(?:\.[0-9][0-9_]*)?(?:[eE][+-]?_*[0-9][0-9_]*)?${suffix}?\b`,
          captures: { 1: { name: 'support.type.primitive.rattle' } },
        },
      ],
    },
    macros: {
      patterns: [
        {
          match: re`\b(macro_rules!)\s*(${id})`,
          captures: {
            1: { name: 'storage.type.rattle' },
            2: { name: 'entity.name.function.macro.rattle' },
          },
        },
        {
          match: re`(\$(?:r#)?[A-Za-z_]\w*)\s*(:)\s*(${any(rattleFragments)})\b`,
          captures: {
            1: { name: 'variable.other.metavariable.rattle' },
            2: { name: 'keyword.operator.rattle' },
            3: { name: 'support.type.fragment.rattle' },
          },
        },
        { name: 'keyword.other.rattle', match: re`\$crate\b` },
        { name: 'variable.other.metavariable.rattle', match: re`\$(?:r#)?[A-Za-z_]\w*` },
        { name: 'entity.name.function.macro.rattle', match: re`\b${id}!(?=\s*[(\[{])` },
      ],
    },
    declarations: {
      patterns: [
        {
          match: re`\b(fn)\s+(${id})`,
          captures: {
            1: { name: 'storage.type.rattle' },
            2: { name: 'entity.name.function.rattle' },
          },
        },
        {
          match: re`\b(struct|enum|trait|type)\s+(${id})`,
          captures: {
            1: { name: 'storage.type.rattle' },
            2: { name: 'entity.name.type.rattle' },
          },
        },
        {
          match: re`\b(mod)\s+(${id})`,
          captures: {
            1: { name: 'storage.type.rattle' },
            2: { name: 'entity.name.namespace.rattle' },
          },
        },
      ],
    },
    // Words that the grammar tests by their spelling, where they stand. Elsewhere they are names.
    contextual: {
      patterns: [
        { name: 'storage.modifier.rattle', match: re`\basm(?=\s+fn\b)` },
        { name: 'storage.modifier.rattle', match: re`\bsafe(?=\s+(?:fn|static)\b)` },
        { name: 'storage.modifier.rattle', match: re`(?<=&)raw(?=\s+(?:const|mut)\b)` },
        {
          name: 'storage.modifier.rattle',
          match: re`(?<![.\w])pin(?=\s+(?!(?:as|else|ensures|ghost|if|in|requires|where)\b)[A-Za-z_])`,
        },
        { name: 'keyword.control.rattle', match: re`(?<=\})\s*\bfinally(?=\s*\{)` },
        {
          match: re`(?<=<|,)\s*(level)\s+(${id})(?=\s*[,>])`,
          captures: {
            1: { name: 'keyword.other.contract.rattle' },
            2: { name: 'variable.parameter.level.rattle' },
          },
        },
        {
          match: re`^\s*(logic)\s+(${id})(?=\s*(?:,|\{|$))`,
          captures: {
            1: { name: 'keyword.other.contract.rattle' },
            2: { name: 'variable.parameter.level.rattle' },
          },
        },
      ],
    },
    lifetimes: {
      patterns: [
        {
          match: re`('\w+)\s*:(?=\s*(?:for|loop|while|\{))`,
          captures: { 1: { name: 'entity.name.label.rattle' } },
        },
        {
          match: re`\b(break|continue)\s+('\w+)`,
          captures: {
            1: { name: 'keyword.control.rattle' },
            2: { name: 'entity.name.label.rattle' },
          },
        },
        { name: 'storage.modifier.lifetime.rattle', match: re`'\w+` },
      ],
    },
    keywords: {
      patterns: [
        // `r#try` is a name.
        { name: 'variable.other.raw.rattle', match: re`\br#[A-Za-z_]\w*` },
        plain(rattleKeywords.control, 'keyword.control.rattle'),
        plain(rattleKeywords.declaration, 'storage.type.rattle'),
        plain(rattleKeywords.modifier, 'storage.modifier.rattle'),
        plain(rattleKeywords.other, 'keyword.other.rattle'),
        plain(rattleKeywords.language, 'variable.language.rattle'),
        plain(rattleKeywords.constant, 'constant.language.rattle'),
        plain(rattleKeywords.reserved, 'invalid.illegal.reserved.rattle'),
        plain(rattlePrimitives, 'support.type.primitive.rattle'),
      ],
    },
    names: {
      patterns: [
        { name: 'constant.other.caps.rattle', match: re`\b[A-Z][A-Z0-9_]+\b` },
        { name: 'entity.name.type.rattle', match: re`\b[A-Z]\w*\b` },
        { name: 'entity.name.function.call.rattle', match: re`\b[a-z_]\w*(?=\(|::<)` },
        { name: 'entity.name.namespace.rattle', match: re`\b[a-z_]\w*(?=::)` },
      ],
    },
    operators: {
      patterns: [
        { name: 'keyword.operator.arrow.rattle', match: '->|=>' },
        {
          name: 'keyword.operator.rattle',
          match: re`<<=|>>=|\.\.=|<<|>>|<=|>=|==|!=|&&|\|\||\.\.|[-+*/%&|^]=|[-+*/%&|^<>=!?@]`,
        },
      ],
    },
    punctuation: {
      patterns: [
        { name: 'punctuation.separator.path.rattle', match: '::' },
        { name: 'punctuation.separator.rattle', match: '[,;:]' },
        { name: 'punctuation.accessor.rattle', match: re`\.` },
        { name: 'punctuation.section.brackets.rattle', match: re`[()\[\]{}]` },
      ],
    },
  },
};
