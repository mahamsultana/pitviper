import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { rattleKeywords } from '../../scripts/grammars.mjs';
import { check, checkSample, refuse } from '../support/expect';
import { scopesAt, tokenize } from '../support/tokenize';

const CONTRACT = 'keyword.other.contract.rattle';
const ANTT = 'meta.embedded.block.antt';
const CLAUSE_NAME = 'entity.name.label.clause.rattle';

test('the keyword table has the 56 entries of keyword.rt, each once', () => {
  const all = Object.values(rattleKeywords).flat();
  assert.equal(all.length, 56);
  assert.equal(new Set(all).size, 56);
});

test('contracts: requires, ensures and panics_only_if hold AnTT', () =>
  checkSample('rattle', 'rattle/chunks.rt', [
    ['requires has_size { 0 < size }', 'requires', CONTRACT],
    ['requires has_size { 0 < size }', 'has_size', CLAUSE_NAME],
    ['requires has_size { 0 < size }', '0 < size', ANTT],
    ['ensures { specs.AllDone (λ it. F-Fn.post work.now it tt) 0 size items }', 'λ', 'keyword.other.lambda.antt'],
    ['panics_only_if { (call : _)', 'panics_only_if', CONTRACT],
    ['panics_only_if { (call : _)', '×', 'keyword.operator.antt'],
    ['#[never_panics]', 'never_panics', 'entity.other.attribute-name.contract.rattle'],
    ['pub fn number_rows', 'number_rows', 'entity.name.function.rattle'],
    ['pub fn each_chunk', 'pub', 'storage.modifier.rattle'],
    ['/// Sets each pixel', 'Sets', 'comment.line.documentation.rattle'],
    ['//! Works on the chunks', 'Works', 'comment.line.documentation.rattle'],
    ['{ between(first, middle, front, size, work) },', 'between', 'entity.name.function.call.rattle'],
  ]));

test('code after a contract is Rattle again', async () => {
  const file = await tokenize('rattle', 'fn f(n: u8)\n    requires { f {x = { n }} }\n{ return; }\n');
  refuse(file, '{ return; }', 'return', ANTT);
  check(file, [['{ return; }', 'return', 'keyword.control.rattle']]);
});

test('each form of clause', () =>
  checkSample('rattle', 'rattle/clauses.rt', [
    ['requires small { n < 100 }', 'small', CLAUSE_NAME],
    ['ghost limit: { ℕ }', 'ghost', CONTRACT],
    ['ghost limit: { ℕ }', 'limit', 'variable.other.ghost.rattle'],
    ['ghost limit: { ℕ }', 'ℕ', 'entity.name.type.antt'],
    ['total_if { forever ≡ false }', 'total_if', CONTRACT],
    ['panics_only_if { ⊥ }', '⊥', ANTT],
    ['canceled { n.new ≡ n.old }', 'canceled', CONTRACT],
    ['always io {', 'always', CONTRACT],
    ['always io {', 'io', CLAUSE_NAME],
    ['requires* { specs.bytes_at place size }', 'requires', CONTRACT],
    ['requires* { specs.bytes_at place size }', '*', 'keyword.operator.contract.rattle'],
    ['requires* { specs.bytes_at place size }', 'bytes_at', ANTT],
    ['spec { λ run. limited_to', 'spec', CONTRACT],
    ['    { n + 1 };', 'n + 1', 'source.rattle'],
    ['assert!(n != 0);', 'assert!', 'entity.name.function.macro.rattle'],
    ['assert!(n != 0);', '!=', 'keyword.operator.rattle'],
    ['io::write(1, b"hi")', 'b"hi"', 'string.quoted.double.rattle'],
  ]));

test('ghost members, fields and imports', async () => {
  await checkSample('rattle', 'rattle/algebra.rt', [
    ['ghost compose: { specs.algebra.Composition };', 'compose', 'variable.other.ghost.rattle'],
    ['ghost decode = { λ _.', 'λ', 'keyword.other.lambda.antt'],
    ['ghost parts: { specs.algebra.Model →', '→', 'keyword.operator.antt'],
    ['let whole = specs.algebra', 'let', 'keyword.control.antt'],
    ['ensures right { result.1 ≡ record {', 'record', 'storage.type.antt'],
    ['#[derive_where(Drop)]', 'derive_where', 'entity.other.attribute-name.rattle'],
    ['(self, Element(PhantomData))', 'self', 'variable.language.rattle'],
  ]);
  await checkSample('rattle', 'rattle/expr.rt', [
    ['ghost { from Rattle.exprc', 'from', 'keyword.control.import.antt'],
    ['ghost { from Rattle.exprc', 'Rattle.exprc.specs.Machine', 'entity.name.namespace.antt'],
    ['ghost { use Rattle.exprc', 'use', 'keyword.control.import.antt'],
    ['while let Some(expr)', 'while', 'keyword.control.rattle'],
  ]);
  const both = await tokenize('rattle', 'ghost x: { A } = { λ it. it };\nfn f() {}\n');
  check(both, [
    ['ghost x', 'λ', ANTT],
    ['fn f', 'fn', 'storage.type.rattle'],
  ]);
});

test('level parameters and raw memory', () =>
  checkSample('rattle', 'rattle/by_layout.rt', [
    ['pub unsafe fn alloc<level l>', 'level', CONTRACT],
    ['pub unsafe fn alloc<level l>', 'unsafe', 'storage.modifier.rattle'],
    ['    logic l', 'logic', CONTRACT],
    ['block_of {l} specs.bytes_at result', 'bytes_at', ANTT],
    ['Err(_) => 0 as *mut u8', '_', 'variable.language.rattle'],
    ['Err(_) => 0 as *mut u8', 'u8', 'support.type.primitive.rattle'],
  ]));

test('an asm fn and its processor clause', () =>
  checkSample('rattle', 'rattle/asm_fn.rt', [
    ['#![total]', 'total', 'entity.other.attribute-name.contract.rattle'],
    ['pub asm fn advance(', 'asm', 'storage.modifier.rattle'],
    ['pub asm fn advance(', 'advance', 'entity.name.function.rattle'],
    ['for "x86-64-v3" { body }', 'for', CONTRACT],
    ['for "x86-64-v3" { body }', 'x86-64-v3', 'string.quoted.double.rattle'],
    ['for "x86-64-v3" { body }', 'body', ANTT],
    ['order: &[u8; 512],', '512', 'constant.numeric.rattle'],
    ['use kernel::{LANES', 'LANES', 'constant.other.caps.rattle'],
  ]));

test("upstream's own lexer test: comments, raw strings and floats", () =>
  checkSample('rattle', 'rattle/lexical.rt', [
    ['(/* ) */ $pair:ident $index:tt)', '/* ) */', 'comment.block.rattle'],
    ['(/* ) */ $pair:ident $index:tt)', '$pair', 'variable.other.metavariable.rattle'],
    ['(/* ) */ $pair:ident $index:tt)', 'ident', 'support.type.fragment.rattle'],
    ['(r"\\", _) => 1,', 'r"\\"', 'string.quoted.double.raw.rattle'],
    ['(_, br#""}"#) => 2,', 'br#""}"#', 'string.quoted.double.raw.rattle'],
    ['(_, br#""}"#) => 2,', '2', 'constant.numeric.rattle'],
    ['/* A comment can hold }', 'another */ one. */', 'comment.block.rattle'],
    ['/* A comment can hold }', 'fn', 'storage.type.rattle'],
    ['1. / 2.', '1.', 'constant.numeric.rattle'],
    ['1. / 2.', '/', 'keyword.operator.rattle'],
    ['1. / 2.', '2.', 'constant.numeric.rattle'],
    ['((5u8, 6u8), ())', '5u8', 'constant.numeric.rattle'],
    ['((5u8, 6u8), ())', 'u8', 'support.type.primitive.rattle'],
    ['rank(r##""#"##, b"\\"}")', 'b"\\"}"', 'string.quoted.double.rattle'],
    ['half() == 0.5', '0.5', 'constant.numeric.rattle'],
  ]));

test('a plain program', () =>
  checkSample('rattle', 'rattle/bank.rt', [
    ['#![dialect(Rust)]', 'dialect', 'entity.other.attribute-name.rattle'],
    ['enum BankError {', 'BankError', 'entity.name.type.rattle'],
    ["fmt::Formatter<'_>", "'_", 'storage.modifier.lifetime.rattle'],
    ['bank.open("Ines", 12_050)', '12_050', 'constant.numeric.rattle'],
    ['println!("total: {}"', 'println!', 'entity.name.function.macro.rattle'],
  ]));

test('numbers, ranges, tuple fields, lifetimes and characters', async () => {
  const file = await tokenize(
    'rattle',
    [
      'let a = 0..10;',
      'let b = pair.0.1;',
      "let c = ('x', b'\\n', '\\u{1f600}', '😀');",
      "fn d<'a>(x: &'a str) {}",
      "'scan: while true { break 'scan; }",
      'let e = 1e-3 + 0xff_u8 + 1.max(2);',
      'let f = r#try;',
    ].join('\n'),
  );
  check(file, [
    ['0..10', '0', 'constant.numeric.rattle'],
    ['0..10', '..', 'keyword.operator.rattle'],
    ['0..10', '10', 'constant.numeric.rattle'],
    ['pair.0.1', '0', 'variable.other.member.rattle'],
    ['pair.0.1', '1', 'variable.other.member.rattle'],
    ['let c', "'x'", 'string.quoted.single.rattle'],
    ['let c', '\\n', 'constant.character.escape.rattle'],
    ['let c', '\\u{1f600}', 'constant.character.escape.rattle'],
    ['let c', "'😀'", 'string.quoted.single.rattle'],
    ["fn d<'a>", "'a", 'storage.modifier.lifetime.rattle'],
    ["'scan: while", "'scan", 'entity.name.label.rattle'],
    ["'scan: while", "'scan", 'entity.name.label.rattle', 1],
    ['let e', '1e-3', 'constant.numeric.rattle'],
    ['let e', '0xff_u8', 'constant.numeric.rattle'],
    ['let e', 'max', 'entity.name.function.call.rattle'],
    ['let f', 'r#try', 'variable.other.raw.rattle'],
  ]);
});

test('contextual words are names where no clause can stand', async () => {
  const file = await tokenize(
    'rattle',
    'fn f(spec: u8, level: u8) {\n    if spec { always } else { pin }\n    let raw = spec;\n}\n',
  );
  for (const [anchor, needle] of [
    ['fn f', 'spec'],
    ['fn f', 'level'],
    ['if spec', 'spec'],
    ['if spec', 'always'],
    ['if spec', 'pin'],
    ['let raw', 'raw'],
  ] as const) {
    refuse(file, anchor, needle, 'keyword');
    refuse(file, anchor, needle, 'storage');
  }
});

test('a hyphen is an operator in Rattle and a letter in AnTT', async () => {
  const file = await tokenize('rattle', 'fn f() {\n    let x = a-b;\n    prove! { find-given };\n}\n');
  check(file, [
    ['let x', '-', 'keyword.operator.rattle'],
    ['prove!', 'prove!', CONTRACT],
    ['prove!', 'find-given', ANTT],
  ]);
  refuse(file, 'prove!', '-', 'keyword.operator');
});

test("a macro's clauses name its variables", async () => {
  // rattle/docs/MACROS.md
  const file = await tokenize(
    'rattle',
    'macro_rules! counters {\n    ($name:ident, $limit:literal) => {\n        pub fn $name(count: u8)\n            requires { count < $limit }\n        {}\n    };\n}\n',
  );
  check(file, [
    ['macro_rules!', 'counters', 'entity.name.function.macro.rattle'],
    ['($name:ident', 'literal', 'support.type.fragment.rattle'],
    ['requires {', '$limit', 'variable.other.metavariable.rattle'],
  ]);
  assert.equal(file.depth, 1);
});

test('words that Rattle reserves and does not use are marked', async () => {
  const file = await tokenize('rattle', 'let x = yield;');
  assert.ok(scopesAt(file, 'yield', 'yield').includes('invalid.illegal.reserved.rattle'));
});
