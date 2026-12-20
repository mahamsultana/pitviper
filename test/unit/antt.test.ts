import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { anttReserved } from '../../scripts/grammars.mjs';
import { check, checkSample, refuse } from '../support/expect';
import { tokenize } from '../support/tokenize';

const DEFINED = 'entity.name.function.antt';
const OPERATOR = 'keyword.operator.symbol.antt';
const HOLE = 'invalid.unimplemented.hole.antt';

test('every reserved word is colored, and only as a whole word', async () => {
  const words = Object.values(anttReserved).flat();
  assert.equal(new Set(words).size, words.length);
  for (const it of words.filter((word) => /^\p{L}+$/u.test(word))) {
    const file = await tokenize('antt', `x ${it} y\nx ${it}-y y\nx ${it}.y y\nx r.${it} y\nx «${it}» y`);
    const colored = file.tokens.filter(
      (token) => token.text.includes(it) && token.scopes.some((s) => /^(?:keyword|storage|support|invalid)/.test(s)),
    );
    // `package.y` is a path from the package's root.
    const expected = it === 'package' ? [0, 2] : [0];
    assert.deepEqual(colored.map((token) => token.line), expected, it);
  }
});

test("the primer's development", () =>
  checkSample('antt', 'antt/Toy.antt', [
    ['from std.HLevel use Discrete', 'from', 'keyword.control.import.antt'],
    ['from std.HLevel use Discrete', 'std.HLevel', 'entity.name.namespace.antt'],
    ['from std.HLevel use Discrete', 'use', 'keyword.control.import.antt'],
    ['pub record IsMeet', 'pub', 'storage.modifier.antt'],
    ['pub record IsMeet', 'record', 'storage.type.antt'],
    ['pub record IsMeet', 'IsMeet', 'entity.name.type.antt'],
    ['pub record IsMeet', 'Type', 'support.type.universe.antt'],
    ['pub record IsMeet', '→', 'keyword.operator.antt'],
    ['pub is_set : IsSet A', 'is_set', DEFINED],
    ['mod _ {ℓ} {A : Type ℓ}', '_', 'variable.language.placeholder.antt'],
    ['infixl 70 ◌⊓◌', 'infixl', 'storage.type.antt'],
    ['infixl 70 ◌⊓◌', '70', 'constant.numeric.antt'],
    ['infixl 70 ◌⊓◌', '◌⊓◌', OPERATOR],
    ['abbrev pub IsUnit : A → Type ℓ', 'abbrev', 'storage.modifier.antt'],
    ['abbrev pub IsUnit : A → Type ℓ', 'IsUnit', DEFINED],
    ['iter_idem (suc n) a =', 'λ', 'keyword.other.lambda.antt'],
    ["iter_idem' = elim [", 'elim', 'keyword.control.antt'],
    ["iter_idem' = elim [", '↦', 'keyword.operator.antt'],
    ["iter_idem' = elim [", '[', 'punctuation.section.brackets.antt'],
    ['lo mid hi : Tri', 'lo', DEFINED],
    ['lo mid hi : Tri', 'hi', DEFINED],
    ['◌⊓ᵗ◌ : Tri → Tri → Tri', '◌⊓ᵗ◌', DEFINED],
    ['iter-hi : (n : ℕ)', 'iter-hi', DEFINED],
    ['mid_cap t = let u : Tri', 'u', 'variable.other.definition.antt'],
    ['-- [4] A concrete instance', 'concrete', 'comment.line.double-dash.antt'],
  ]));

test("the primer's snippets", () =>
  checkSample('antt', 'antt/Snippets.antt', [
    ["const' {ℓ κ} : {A", "const'", DEFINED],
    ['instance abbrev nat_default : Default ℕ', 'instance', 'storage.modifier.antt'],
    ['instance abbrev nat_default : Default ℕ', 'nat_default', DEFINED],
    ['pattern abbrev two+ : ℕ → ℕ', 'pattern', 'storage.modifier.antt'],
    ['pattern abbrev two+ : ℕ → ℕ', 'two+', DEFINED],
    ['open ℕ• use point as base', 'open', 'keyword.control.import.antt'],
    ['open ℕ• use point as base', 'as', 'keyword.control.import.antt', 0],
    ['two_ticks = do', 'do', 'keyword.control.antt'],
    ['t1 n = rw zero-add refl', 'rw', 'support.function.tactic.antt'],
    ['t12 P h k = hlevel', 'hlevel', 'support.function.tactic.antt'],
    ['first_of_two p = let record { x = a; .. } = p in a', '..', 'keyword.operator.antt'],
    ['unfolding Triple', 'unfolding', 'storage.type.antt'],
    ['data Vec (A : Type 0)', 'Vec', 'entity.name.type.antt'],
    ['twice-half n = let h : ℕ', 'h', 'variable.other.definition.antt', 1],
  ]));

test('holes', () =>
  checkSample('antt', 'antt/Holes.antt', [
    ['unit_right₁ {u} hu a = ?', '?', HOLE],
    ['?rest', '?rest', HOLE],
    ['{! hu u !}', '{!', HOLE],
    ['{! hu u !}', '!}', HOLE],
  ]));

test('cubical forms', () =>
  checkSample('antt', 'antt/Cubes.antt', [
    ['(i j : 𝕀) → A [ i = 0', '𝕀', 'support.type.cubical.antt'],
    ['(i j : 𝕀) → A [ i = 0', '|', 'keyword.operator.antt'],
    ['move A a = coe 0 1 (k. A k) a', 'coe', 'keyword.other.kan.antt'],
    ['then {a = a} p q = λ i. hcom', 'hcom', 'keyword.other.kan.antt'],
  ]));

test('library and generated names', async () => {
  await checkSample('antt', 'antt/Algebra.antt', [
    ['pub mod Ring', 'Ring', 'entity.name.namespace.antt'],
    ['mod Algebra {ℓ} where', 'Algebra', 'entity.name.namespace.antt'],
    ['mod Algebra {ℓ} where', 'where', 'storage.type.antt'],
    ['pub ◌·◌ : G → G → G', '◌·◌', DEFINED],
    ['unfoldable pub loop_group', 'unfoldable', 'storage.modifier.antt'],
  ]);
  await checkSample('antt', 'antt/ChunksProofs.antt', [
    ['mod proofs {𝓁} ⦃this_target', 'proofs', 'entity.name.namespace.antt'],
    ['use Rattle.chunks.crate.needs {𝓁} as needs', 'as', 'keyword.control.import.antt'],
    ['pub between-work-requires : needs', 'between-work-requires', DEFINED],
    ['pub from Rattle.core.specs.Lemmas.Auto use with_lists', 'from', 'keyword.control.import.antt'],
  ]);
});

test('bytes, numerals and the comments behind them', () =>
  checkSample('antt', 'antt/Literals.antt', [
    ["if is_between b'0' b'9' it", "b'0'", 'constant.numeric.byte.antt'],
    ["else if it == b'n' then Some b'\\n'", "b'\\n'", 'constant.numeric.byte.antt'],
    ['at 0 == 0x22 then Some (string', '0x22', 'constant.numeric.antt'],
    ['-- a float has to be decimal', 'decimal', 'comment.line.double-dash.antt'],
    ['char string byte_string c_string : Text → Value', 'byte_string', DEFINED],
  ]));

test('what only looks like something else', async () => {
  const file = await tokenize(
    'antt',
    [
      'f = a--b n+n x=y [] even?',
      '{- one {- two -} still -} g : T',
      '«in» : T',
      's = "a -- b \\n" -- c',
      'record r { f = a }',
      'r.data',
      '3kg 1__0 1_000',
      'from : ℕ',
      'pub ruleset steps = (lane, given)',
      'use package.lib.M as m',
    ].join('\n'),
  );
  for (const needle of ['a--b', 'n+n', 'x=y', '[]', 'even?']) {
    refuse(file, 'f = a--b', needle, 'comment');
    refuse(file, 'f = a--b', needle, 'keyword.operator.antt');
    refuse(file, 'f = a--b', needle, 'invalid');
  }
  refuse(file, 'r.data', 'data', 'storage');
  refuse(file, '3kg', '3kg', 'constant');
  refuse(file, '3kg', '1__0', 'constant');
  refuse(file, 'record r {', 'r', 'entity');
  check(file, [
    ['{- one', 'still', 'comment.block.antt'],
    ['{- one', 'T', 'entity.name.type.antt'],
    ['«in»', '«in»', DEFINED],
    ['s = "a', '--', 'string.quoted.double.antt'],
    ['s = "a', '\\n', 'constant.character.escape.antt'],
    ['s = "a', 'c', 'comment.line.double-dash.antt'],
    ['3kg', '1_000', 'constant.numeric.antt'],
    ['from : ℕ', 'from', DEFINED],
    ['pub ruleset', 'ruleset', 'storage.type.antt'],
    ['pub ruleset', 'steps', 'entity.name.function.ruleset.antt'],
    ['use package', 'package.lib.M', 'entity.name.namespace.antt'],
  ]);
});
