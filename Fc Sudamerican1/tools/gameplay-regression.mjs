import assert from 'node:assert/strict';
import { TEAMS } from '../src/data/TeamsData.js';
import { Match } from '../src/match/Match.js';
import * as Actions from '../src/match/Actions.js';
import { UserControl } from '../src/match/UserControl.js';
import { solveShot } from '../src/match/Physics.js';
import { createMatchObjective, resolveMatchObjective } from '../src/career/ProgressionSystem.js';

function prepareKick(options = {}) {
  const match = new Match({
    home: TEAMS[0],
    away: TEAMS[1],
    userSide: 0,
    halfMinutes: 1,
    seed: 71,
    playerCareerMode: !!options.playerCareerMode,
  });
  const player = match.teams[0].players.find((candidate) => !candidate.isGK);
  player.x = 0;
  player.z = 0;
  match.ball.owner = player;
  match.ball.x = player.x;
  match.ball.y = 0.12;
  match.ball.z = player.z;
  return { match, player };
}

function shotElevation(options) {
  const { match, player } = prepareKick();
  assert.equal(Actions.shoot(match, player, { power: 1, ...options }), true);
  player.pending.fn();
  return Math.atan2(match.ball.vy, Math.hypot(match.ball.vx, match.ball.vz));
}

{
  const { match, player } = prepareKick();
  const mate = player.team.players.find((candidate) => candidate !== player && !candidate.isGK);
  mate.x = player.x + 24;
  mate.z = player.z;
  assert.equal(Actions.lob(match, player, { target: mate, power: 0.5 }), true);
  player.pending.fn();
  assert.equal(match.ball.vy, 0, 'Lob inputs must produce a ground pass');
  assert.equal(match.ball.lift, 0, 'Ground passes must not gain upward lift');
}

{
  const normalShot = shotElevation({});
  const placedShot = shotElevation({ finesse: true });
  const controlledTarget = solveShot(52, 40, 0.65, 0, 0.12, -0.28).elev;
  const crossbarTarget = solveShot(52, 40, 2.65, 0, 0.12, -0.28).elev;
  assert.ok(normalShot < 0.25, `Expected a controlled default shot, got ${normalShot} rad`);
  assert.ok(placedShot < 0.25, `Expected a controlled placed shot, got ${placedShot} rad`);
  assert.ok(controlledTarget < crossbarTarget, 'Low shot targeting should use a flatter trajectory');
}

{
  const { match, player } = prepareKick();
  assert.equal(Actions.shoot(match, player, { power: 1, aimY: 2.4, style: 'power' }), true);
  player.pending.fn();
  assert.ok(match.ball.vy <= 0.65, 'Shots aimed high must stay low');
  assert.ok(match.ball.lift <= 0, 'Shots must not gain upward lift');
}

{
  const { match, player } = prepareKick();
  assert.equal(Actions.chip(match, player, { power: 0.8 }), true);
  player.pending.fn();
  assert.ok(match.ball.vy <= 0.65, 'Chip inputs must become low shots');
  assert.ok(match.ball.lift <= 0, 'Chip inputs must not gain upward lift');
}

{
  const { match, player } = prepareKick();
  match.firePenaltyKick(player, { power: 0.8, aimY: 2, chip: true });
  player.pending.fn();
  assert.ok(match.ball.vy <= 0.65, 'Penalty shots must stay low');
}

{
  const { match, player } = prepareKick();
  const mate = player.team.players.find((candidate) => candidate !== player && !candidate.isGK);
  const plan = { t: mate, x: mate.x + 8, z: mate.z, time: 0.5 };
  assert.equal(Actions.throughPass(match, player, { plan, lofted: true }), true);
  player.pending.fn();
  assert.equal(match.ball.vy, 0, 'Double-tap through passes must stay on the ground');
}

{
  const { match, player } = prepareKick();
  assert.equal(Actions.cross(match, player, { power: 0.8 }), true);
  player.pending.fn();
  assert.equal(match.ball.vy, 0, 'Crosses must stay on the ground');
  assert.equal(match.ball.lift, 0, 'Crosses must not gain upward lift');
}

{
  const { match, player } = prepareKick();
  assert.equal(Actions.header(match, player, 'pass', { dirx: 1 }), undefined);
  assert.equal(match.ball.vy, 0, 'Header passes must not be lifted');
}

{
  const { match, player } = prepareKick({ playerCareerMode: true });
  const controls = new UserControl(match, { move: { x: 0, z: 0 } }, player.team.side);
  for (const dir of [-1, 1]) {
    player.team.dir = dir;
    const right = controls.cameraMovement(player, { x: 1, z: 0 });
    const forward = controls.cameraMovement(player, { x: 0, z: -1 });
    assert.ok(Math.abs(right.x) < 1e-9);
    assert.equal(right.z, dir, 'Screen-right input must move right relative to the pro camera');
    assert.equal(forward.x, dir, 'Screen-up input must move toward the attacking goal');
    assert.ok(Math.abs(forward.z) < 1e-9);
  }
}

{
  const career = {
    week: 4,
    news: [],
    player: { skillPoints: 0, morale: 60, xp: 20, xpNeed: 200, level: 1 },
  };
  const fixture = { week: 4, matchObjective: createMatchObjective(2) };
  const performance = {
    rating: 8.1, goals: 1, assists: 0, passes: 22, dribbles: 2, xpGain: 100, leveled: false,
  };
  const objective = resolveMatchObjective(career, fixture, performance);
  const xpAfterCompletion = career.player.xp;
  resolveMatchObjective(career, fixture, performance);
  assert.equal(objective.completed, true);
  assert.equal(career.player.skillPoints, 1);
  assert.equal(career.player.morale, 64);
  assert.equal(career.player.xp, xpAfterCompletion, 'Repeated resolution must not duplicate rewards');

  const failedFixture = { week: 5, matchObjective: createMatchObjective(1) };
  const failed = resolveMatchObjective(career, failedFixture, { ...performance, goals: 0 });
  assert.equal(failed.completed, false);
  assert.equal(career.player.skillPoints, 1, 'Failed objectives must not award skill points');
}

console.log('Gameplay regression checks passed.');
