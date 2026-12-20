import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { register } from './auth.mjs';
import { invoke } from './dispatcher.mjs';

test('pilot command failures roll back and distinguish budgets, conflicts and validation', async t => {
  const app = Fastify();
  t.after(() => app.close());
  const full = n => Array(n).fill(Date.now());
  const body = {
    users: { a: { id: 'a' }, b: { id: 'b' } }, friends: {}, chats: {}, projects: {},
    chatLimits: { 'send:a': full(35), 'reports:a': full(5), 'friends:a': full(25) },
    teams: { alpha: { id: 'alpha', name: 'Alpha', tag: 'ONE', members: {} } }
  };
  const queries = [];
  const pool = { async connect() {
    return { release() {}, async query(sql) {
      queries.push(sql);
      if (sql.includes('pilot_graph')) return { rows: [{ body: structuredClone(body) }] };
      if (sql.includes('pilot_sessions')) return { rows: [{ id: 'a' }] };
      return { rows: [] };
    } };
  } };
  register(app,{ pool, allowed: () => true, invoke(ctx, cmd, b) {
    if (cmd === 'internal') throw Error('Внутренняя ошибка с закрытым параметром');
    return invoke(ctx, cmd, b);
  } });
  for (const [cmd, b, status] of [
    ['chat.send', { id: 'b', text: 'Тест' }, 429],
    ['chat.report', { id: 'b', reason: 'Тест' }, 429],
    ['chat.friend', { id: 'b' }, 429],
    ['teams.create', { name: 'alpha', tag: 'TWO' }, 409],
    ['teams.create', { name: 'Beta', tag: 'one' }, 409],
    ['teams.create', { name: 'Beta', tag: '*' }, 400],
    ['profile.unknown', {}, 400],
    ['projects.save', { kind: 'map', data: {} }, 400],
    ['projects.save', { kind: 'drone', data: {} }, 400],
    ['events.create', { courseId: 'oval-75', title: 'Тест', team: false, hidden: false,
      start: { toString: 'invalid' }, end: Date.now() + 60000 }, 400],
    ['internal', {}, 503]
  ]) {
    const reply = await app.inject({ method: 'POST', url: '/api/social/pilot', payload: { cmd, b },
      headers: { origin: 'http://localhost:5173', cookie: 'quadro_pilot_session=' + 'b'.repeat(64) } });
    assert.equal(reply.statusCode, status, cmd);
    assert.ok(reply.json().error);
    assert.doesNotMatch(reply.body, /закрытым параметром/);
    assert.equal(queries.at(-1), 'ROLLBACK');
  }
});
