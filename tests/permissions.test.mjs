import test from 'node:test';
import assert from 'node:assert/strict';
import { canExecute } from '../server/permissions.ts';

test('un permesso negato blocca tutte le azioni collegate', () => {
  for (const type of ['write', 'append', 'write_file', 'systask']) {
    assert.equal(canExecute(type, { files: false }), false, type);
  }
  assert.equal(canExecute('run_python', { python: false }), false);
  assert.equal(canExecute('build', { build: false }), false);
  assert.equal(canExecute('pay', { pay: false }), false);
  assert.equal(canExecute('pubblica_sito', { pubblica: false }), false);
});

test('un permesso concesso o un\'azione senza permesso passano', () => {
  assert.equal(canExecute('write', { files: true }), true);
  assert.equal(canExecute('none', { files: false }), true);
});
