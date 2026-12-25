import assert from 'node:assert/strict';
import { TEAMS } from '../src/data/TeamsData.js';
import { Match } from '../src/match/Match.js';
import * as Actions from '../src/match/Actions.js';
import { solveShot } from '../src/match/Physics.js';
import { createMatchObjective, resolveMatchObjective } from '../src/career/ProgressionSystem.js';

function prepareKick() {
  const match = new Match({
    home: TEAMS[0],
    away: TEAMS[1],
    userSide: 0,
    halfMinutes: 1,
    seed: 71,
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
  const elevation = Math.atan2(match.ball.vy, Math.hypot(match.ball.vx, match.ball.vz));
  assert.ok(elevation > 0 && elevation < 0.35, `Expected a controlled lob, got ${elevation} rad`);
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
