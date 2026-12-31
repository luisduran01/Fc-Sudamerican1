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
  assert.ok(match.ball.vy > 2.5 && match.ball.vy <= 11.4, `Lob pass must arc realistically without skying, got vy=${match.ball.vy}`);
  assert.ok(match.ball.lift <= 0.16, 'Lob passes must stay controlled in lift');
}

{
  const normalShot = shotElevation({});
  const placedShot = shotElevation({ finesse: true });
  const controlledTarget = solveShot(52, 35, 0.65, 0, 0.12, -0.28).elev;
  const crossbarTarget = solveShot(52, 35, 2.15, 0, 0.12, -0.28).elev;
  assert.ok(normalShot > 0.04 && normalShot <= 0.36, `Expected a controlled default shot, got ${normalShot} rad`);
  assert.ok(placedShot > 0.04 && placedShot <= 0.36, `Expected a controlled placed shot, got ${placedShot} rad`);
  assert.ok(controlledTarget < crossbarTarget, 'Low shot targeting should use a flatter trajectory');
}

{
  const { match, player } = prepareKick();
  assert.equal(Actions.shoot(match, player, { power: 1, aimY: 2.0, style: 'power' }), true);
  player.pending.fn();
  assert.ok(match.ball.vy > 1.5 && match.ball.vy <= 10.0, `Power shot must lift cleanly under cap, got vy=${match.ball.vy}`);
  assert.ok(match.ball.lift <= 0.06, 'Power shots must not float upward');
}

{
  const { match, player } = prepareKick();
  player.x = 34; player.z = 0;
  match.ball.x = 34.35; match.ball.z = 0;
  assert.equal(Actions.chip(match, player, { power: 0.6 }), true);
  player.pending.fn();
  assert.ok(match.ball.vy > 4.0 && match.ball.vy <= 12.2, `Chip shot must loop cleanly, got vy=${match.ball.vy}`);
  assert.ok(match.ball.lift > 0 && match.ball.lift <= 0.24, 'Chip shot should have controlled backspin lift');
}

{
  const { match, player } = prepareKick();
  player.x = 34; player.z = 0;
  match.ball.x = 34.35; match.ball.z = 0;
  assert.equal(Actions.liftedShot(match, player, { power: 0.65 }), true);
  player.pending.fn();
  assert.ok(match.ball.vy > 3.5 && match.ball.vy <= 10.0, `Lifted shot must rise under cap, got vy=${match.ball.vy}`);
}

{
  const { match, player } = prepareKick();
  player.x = 41.5; player.z = 0;
  match.ball.x = 41.5; match.ball.z = 0;
  match.firePenaltyKick(player, { power: 0.55, aimY: 1.7, chip: true });
  player.pending.fn();
  assert.ok(match.ball.vy > 3.0 && match.ball.vy <= 12.2, `Panenka penalty must lift cleanly, got vy=${match.ball.vy}`);
}

{
  const { match, player } = prepareKick();
  const mate = player.team.players.find((candidate) => candidate !== player && !candidate.isGK);
  const plan = { t: mate, x: mate.x + 8, z: mate.z, time: 0.5 };
  assert.equal(Actions.throughPass(match, player, { plan, lofted: true }), true);
  player.pending.fn();
  assert.equal(match.ball.vy, 0, 'Through passes must stay on the ground');
}

{
  const { match, player } = prepareKick();
  player.x = 40; player.z = 22;
  match.ball.x = 40; match.ball.z = 22;
  assert.equal(Actions.cross(match, player, { power: 0.6, whipped: true }), true);
  player.pending.fn();
  assert.ok(match.ball.vy > 2.5 && match.ball.vy <= 10.4, `Whipped cross must arc cleanly, got vy=${match.ball.vy}`);
}

{
  const { match, player } = prepareKick();
  assert.equal(Actions.header(match, player, 'pass', { dirx: 1 }), undefined);
  assert.ok(match.ball.vy >= 0 && match.ball.vy <= 2.8, `Header passes must stay controlled, got vy=${match.ball.vy}`);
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
