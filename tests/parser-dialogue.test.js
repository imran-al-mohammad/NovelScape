'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseNovel_, nsAddChapters_, nsApplyAliases_ } = require('../js/parser.js');

const cast = [
  { name: 'Alice', aliases: ['Alice'], gender: 'f' },
  { name: 'Bob', aliases: ['Bob'], gender: 'm' }
];

function dialogue(text, people = cast) {
  const novel = parseNovel_('Chapter One\n\n' + text, { cast: people });
  return novel.chapters.flatMap(ch => ch.blocks).filter(block => block.t === 'd');
}

test('explicit speech tags retain their named speaker', () => {
  const lines = dialogue('Alice said, “One.”\n\nBob replied, “Two.”');
  assert.deepEqual(lines.map(line => [line.c, line.k]), [[0, 0.98], [1, 0.98]]);
});

test('untagged lines are not assigned by alternating turn order', () => {
  const lines = dialogue('Alice said, “One.”\n\nBob said, “Two.”\n\n“Three.”\n\n“Four.”');
  assert.deepEqual(lines.map(line => line.c), [0, 1, null, null]);
});

test('intervening narration prevents turn-order attribution', () => {
  const lines = dialogue('Alice said, “One.”\n\nBob said, “Two.”\n\nThe room was silent.\n\n“Three.”');
  assert.equal(lines.at(-1).c, null);
});

test('a gendered pronoun is left unattributed when multiple cast members fit', () => {
  const people = [
    { name: 'Alice', aliases: ['Alice'], gender: 'f' },
    { name: 'Ada', aliases: ['Ada'], gender: 'f' },
    { name: 'Bob', aliases: ['Bob'], gender: 'm' }
  ];
  const lines = dialogue('Alice said, “One.”\n\nAda said, “Two.”\n\n“Three,” she said.', people);
  assert.equal(lines.at(-1).c, null);
});

test('a pronoun can resolve when only one cast member matches', () => {
  const lines = dialogue('Alice looked at Bob. “Are you ready?” she asked.');
  assert.equal(lines[0].c, 0);
});

test('an explicit nickname introduction is learned and used in later dialogue tags', () => {
  const novel = parseNovel_('Chapter One\n\nRobert, also known as Bob, said, “Hello.”\n\n“Come back,” called Bob.', {
    cast: [{ name: 'Robert', aliases: ['Robert'], gender: 'm' }]
  });
  const lines = novel.chapters.flatMap(ch => ch.blocks).filter(block => block.t === 'd');
  assert.ok(novel.characters[0].aliases.includes('Bob'));
  assert.deepEqual(lines.map(line => line.c), [0, 0]);
});

test('aliases carried from an earlier volume retain the existing character identity', () => {
  const first = parseNovel_('Chapter One\n\nRobert said, “One.”', { cast: [{ name: 'Robert', aliases: ['Robert', 'Bob'], gender: 'm' }] });
  const next = parseNovel_('Chapter One\n\n“Two,” called bOb.', { cast: first.characters });
  const line = next.chapters.flatMap(ch => ch.blocks).find(block => block.t === 'd');
  assert.equal(next.characters.length, 1);
  assert.equal(next.characters[0].name, 'Robert');
  assert.equal(line.c, 0);
});

test('edited aliases resolve existing dialogue tags case-insensitively', () => {
  const novel = { characters: [{ id: 0, name: 'Robert', aliases: [] }], chapters: [{ blocks: [{ t: 'd', c: null, k: 0, s: [['q', '“Come back,”'], ['n', 'called bOb.']] }] }] };
  nsApplyAliases_(novel, { 0: ['Bobby', 'Bob'] });
  assert.equal(novel.chapters[0].blocks[0].c, 0);
});

test('an alias in the object of a speech tag does not replace its speaker', () => {
  const novel = { characters: [{ id: 0, name: 'Alice', aliases: [] }, { id: 1, name: 'Bob', aliases: [] }], chapters: [{ blocks: [{ t: 'd', c: null, k: 0, s: [['q', '“Go.”'], ['n', 'Alice said to Bob.']] }] }] };
  nsApplyAliases_(novel, {});
  assert.equal(novel.chapters[0].blocks[0].c, 0);
});

test('a nickname shared by two cast members remains unattributed', () => {
  const novel = { characters: [{ id: 0, name: 'Robert', aliases: [] }, { id: 1, name: 'Robin', aliases: [] }], chapters: [{ blocks: [{ t: 'd', c: 0, k: 0.98, s: [['q', '“Come back,”'], ['n', 'called Bob.']] }] }] };
  nsApplyAliases_(novel, { 0: ['Bob'], 1: ['Bob'] });
  assert.equal(novel.chapters[0].blocks[0].c, null);
});

test('removing an alias clears old attribution that depended on it', () => {
  const novel = { characters: [{ id: 0, name: 'Robert', aliases: [] }], chapters: [{ blocks: [{ t: 'd', c: 0, k: 0.98, s: [['q', '“Come back,”'], ['n', 'called Bob.']] }] }] };
  nsApplyAliases_(novel, {}, {}, ['Bob']);
  assert.equal(novel.chapters[0].blocks[0].c, null);
});

test('same-numbered chapters from separate series volumes are kept as separate chapters', () => {
  const character = { id: 0, name: 'Alice', aliases: ['Alice'], gender: 'f', mentions: 1, lines: 1 };
  const old = { meta: { title: 'Series' }, credits: {}, characters: [character], chapters: [{ title: 'Chapter 1', part: 'Volume One', chars: 9, blocks: [{ t: 'p', x: 'First volume.' }] }] };
  const more = { meta: { title: 'Series' }, credits: {}, characters: [character], chapters: [{ title: 'Chapter 1', part: 'Volume Two', chars: 10, blocks: [{ t: 'p', x: 'Second volume.' }] }] };
  const result = nsAddChapters_(old, more, 'both');
  assert.equal(result.clash.length, 0);
  assert.equal(result.novel.chapters.length, 2);
  assert.deepEqual(result.novel.chapters.map(ch => ch.part), ['Volume One', 'Volume Two']);
});
