import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, createWorkflow } from './state.js';

test('new_task clears a stale condition and retains explicitly supplied task metadata', () => {
  const workflow = {
    ...createWorkflow(),
    state: 'coding',
    goal: 'Previous task',
    condition: 'Previous verification condition',
    activeTask: 'Previous task',
  };

  const next = apply(workflow, 'new_task', {
    goal: 'New task',
    activeTask: 'New task',
    ts: 10,
  });

  assert.equal(next.condition, null);
  assert.equal(next.goal, 'New task');
  assert.equal(next.activeTask, 'New task');
});

test('start_task preserves its explicit goal and verification condition', () => {
  const workflow = {
    ...createWorkflow(),
    state: 'planning',
    condition: 'Previous verification condition',
  };

  const next = apply(workflow, 'start_task', {
    goal: 'New task',
    condition: 'New verification condition',
    ts: 10,
  });

  assert.equal(next.state, 'coding');
  assert.equal(next.goal, 'New task');
  assert.equal(next.activeTask, 'New task');
  assert.equal(next.condition, 'New verification condition');
  assert.deepEqual(next.history.map(({ event }) => event), ['new_task', 'plan_complete', 'run_start']);
});
