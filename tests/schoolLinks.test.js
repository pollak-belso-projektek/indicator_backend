import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakePrisma } from './helpers/fakePrisma.js';
import { modelsFromSchema } from './helpers/schema.js';

const delegates = Object.fromEntries(modelsFromSchema().flatMap(m => [[m.name[0].toLowerCase() + m.name.slice(1), m.name], [m.name, m.name]]));
const tables = {};
const prisma = createFakePrisma(delegates, undefined, tables);
mock.module('../utils/prisma.js', { defaultExport: prisma });
const { removeUnsubmittedLinks } = await import('../services/alapadatok.service.js');

const SCHOOL = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

beforeEach(() => {
  tables.Szakirany_Szakma = [
    { szakirany_id: 'gep', szakma_id: 'mech1' },
    { szakirany_id: 'gep', szakma_id: 'mech2' },
    { szakirany_id: 'gep', szakma_id: 'karosszeria' },
    { szakirany_id: 'szep', szakma_id: 'fodrasz' },
  ];
  tables.Alapadatok_Szakirany = [
    { alapadatok_id: SCHOOL, szakirany_id: 'gep' },
    { alapadatok_id: SCHOOL, szakirany_id: 'szep' },
    { alapadatok_id: OTHER, szakirany_id: 'gep' },
  ];
  tables.Alapadatok_Szakma = [
    { alapadatok_id: SCHOOL, szakma_id: 'mech1' },
    { alapadatok_id: SCHOOL, szakma_id: 'mech2' },
    { alapadatok_id: SCHOOL, szakma_id: 'karosszeria' },
    { alapadatok_id: SCHOOL, szakma_id: 'fodrasz' },
    { alapadatok_id: SCHOOL, szakma_id: 'outside-sectors' },
    { alapadatok_id: OTHER, szakma_id: 'mech2' },
  ];
});

const schoolSzakma = (school = SCHOOL) => tables.Alapadatok_Szakma.filter(r => r.alapadatok_id === school).map(r => r.szakma_id).sort();
const existing = () => [['gep', 'szep'], ['mech1', 'mech2', 'karosszeria', 'fodrasz', 'outside-sectors']];

test('a profession removed in the editor is unlinked from the school on save', async () => {
  await removeUnsubmittedLinks(SCHOOL, ...existing(), ['gep', 'szep'], ['mech1', 'karosszeria', 'fodrasz']);
  assert.deepEqual(schoolSzakma(), ['fodrasz', 'karosszeria', 'mech1', 'outside-sectors']);
  assert.deepEqual(schoolSzakma(OTHER), ['mech2'], 'other schools keep their links');
  assert.equal(tables.Szakirany_Szakma.length, 4, 'shared dictionary is not changed');
});

test('a removed sector is unlinked together with its professions', async () => {
  await removeUnsubmittedLinks(SCHOOL, ...existing(), ['gep'], ['mech1', 'mech2', 'karosszeria']);
  assert.deepEqual(tables.Alapadatok_Szakirany.filter(r => r.alapadatok_id === SCHOOL).map(r => r.szakirany_id), ['gep']);
  assert.deepEqual(schoolSzakma(), ['karosszeria', 'mech1', 'mech2', 'outside-sectors']);
  assert.equal(tables.Alapadatok_Szakirany.filter(r => r.alapadatok_id === OTHER).length, 1);
});

test('saving without changes removes nothing', async () => {
  const result = await removeUnsubmittedLinks(SCHOOL, ...existing(), ['gep', 'szep'], ['mech1', 'mech2', 'karosszeria', 'fodrasz']);
  assert.deepEqual(result, { removedSzakiranyIds: [], removedSzakmaIds: [] });
  assert.equal(schoolSzakma().length, 5);
});
