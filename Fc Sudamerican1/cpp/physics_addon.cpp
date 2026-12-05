#include <node_api.h>
#include <cstdint>
#include "physics_engine.hpp"

namespace {

inline double get_double(napi_env env, napi_value v) {
  double out = 0.0;
  napi_get_value_double(env, v, &out);
  return out;
}

inline int32_t get_int(napi_env env, napi_value v) {
  int32_t out = 0;
  napi_get_value_int32(env, v, &out);
  return out;
}

inline bool get_bool(napi_env env, napi_value v) {
  bool out = false;
  if (napi_get_value_bool(env, v, &out) == napi_ok) return out;
  double d = 0.0;
  if (napi_get_value_double(env, v, &d) == napi_ok) return d > 0.5;
  return false;
}

inline double* get_f64_ptr(napi_env env, napi_value v, size_t minLen, size_t* outLen = nullptr) {
  napi_typedarray_type type;
  size_t len = 0;
  void* data = nullptr;
  napi_value buf;
  size_t offset = 0;
  if (napi_get_typedarray_info(env, v, &type, &len, &data, &buf, &offset) != napi_ok) return nullptr;
  if (type != napi_float64_array || len < minLen) return nullptr;
  if (outLen) *outLen = len;
  return static_cast<double*>(data);
}

inline float* get_f32_ptr(napi_env env, napi_value v, size_t minLen) {
  napi_typedarray_type type;
  size_t len = 0;
  void* data = nullptr;
  napi_value buf;
  size_t offset = 0;
  if (napi_get_typedarray_info(env, v, &type, &len, &data, &buf, &offset) != napi_ok) return nullptr;
  if (type != napi_float32_array || len < minLen) return nullptr;
  return static_cast<float*>(data);
}

inline napi_value make_undef(napi_env env) {
  napi_value undef;
  napi_get_undefined(env, &undef);
  return undef;
}

napi_value js_step_ball(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  size_t len = 0;
  double* buf = get_f64_ptr(env, args[0], 8, &len);
  if (!buf) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=8)");
    return nullptr;
  }
  const double dt = get_double(env, args[1]);
  const int surface = argc >= 3 ? get_int(env, args[2]) : 0;
  const double windX = argc >= 4 ? get_double(env, args[3]) : 0.0;
  const double windZ = argc >= 5 ? get_double(env, args[4]) : 0.0;
  const double airDensity = argc >= 6 ? get_double(env, args[5]) : 1.0;
  const double localRestMul = argc >= 7 ? get_double(env, args[6]) : 1.0;
  const double localDragMul = argc >= 8 ? get_double(env, args[7]) : 1.0;
  const double localRollMul = argc >= 9 ? get_double(env, args[8]) : 1.0;

  fc_physics::BallState s;
  s.x = buf[0]; s.y = buf[1]; s.z = buf[2];
  s.vx = buf[3]; s.vy = buf[4]; s.vz = buf[5];
  s.spinY = buf[6]; s.lift = buf[7];
  if (len >= 15) {
    s.wx = buf[12];
    s.wy = buf[13];
    s.wz = buf[14];
  } else {
    fc_physics::sync_spin_3d(s);
  }
  const double bounce = fc_physics::step_ball(s, dt, surface, windX, windZ, airDensity, localRestMul, localDragMul, localRollMul);
  buf[0] = s.x; buf[1] = s.y; buf[2] = s.z;
  buf[3] = s.vx; buf[4] = s.vy; buf[5] = s.vz;
  buf[6] = s.spinY; buf[7] = s.lift;
  if (len >= 15) {
    buf[12] = s.wx;
    buf[13] = s.wy;
    buf[14] = s.wz;
  }

  napi_value ret;
  napi_create_double(env, bounce, &ret);
  return ret;
}

napi_value js_step_ball_substeps(napi_env env, napi_callback_info info) {
  size_t argc = 12;
  napi_value args[12];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  size_t len = 0;
  double* buf = get_f64_ptr(env, args[0], 12, &len);
  if (!buf) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=12)");
    return nullptr;
  }
  const int nSub = get_int(env, args[1]);
  const double dt = get_double(env, args[2]);
  const int surface = get_int(env, args[3]);
  const double limX = get_double(env, args[4]);
  const double limZ = get_double(env, args[5]);
  const double windX = argc >= 7 ? get_double(env, args[6]) : 0.0;
  const double windZ = argc >= 8 ? get_double(env, args[7]) : 0.0;
  const double airDensity = argc >= 9 ? get_double(env, args[8]) : 1.0;
  const double localRestMul = argc >= 10 ? get_double(env, args[9]) : 1.0;
  const double localDragMul = argc >= 11 ? get_double(env, args[10]) : 1.0;
  const double localRollMul = argc >= 12 ? get_double(env, args[11]) : 1.0;

  fc_physics::step_ball_substeps(buf, static_cast<int>(len), nSub, dt, surface, limX, limZ,
                                 windX, windZ, airDensity, localRestMul, localDragMul, localRollMul);

  return make_undef(env);
}

napi_value js_collide_goal(napi_env env, napi_callback_info info) {
  size_t argc = 4;
  napi_value args[4];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* buf = get_f64_ptr(env, args[0], 10);
  if (!buf) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=10)");
    return nullptr;
  }
  const double px = get_double(env, args[1]);
  const double py = get_double(env, args[2]);
  const double pz = get_double(env, args[3]);

  fc_physics::BallState s;
  s.x = buf[0]; s.y = buf[1]; s.z = buf[2];
  s.vx = buf[3]; s.vy = buf[4]; s.vz = buf[5];
  s.spinY = buf[6]; s.lift = buf[7];
  s.inNet = static_cast<int>(buf[8]);
  s.hit = buf[9];

  const int ev = fc_physics::collide_goal(s, px, py, pz);
  buf[0] = s.x; buf[1] = s.y; buf[2] = s.z;
  buf[3] = s.vx; buf[4] = s.vy; buf[5] = s.vz;
  buf[6] = s.spinY; buf[7] = s.lift;
  buf[8] = static_cast<double>(s.inNet);
  buf[9] = s.hit;

  napi_value ret;
  napi_create_int32(env, ev, &ret);
  return ret;
}

napi_value js_compute_reception(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value args[2];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* in = get_f64_ptr(env, args[0], 14);
  double* out = get_f64_ptr(env, args[1], 8);
  if (!in || !out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Arrays for computeReception");
    return nullptr;
  }
  fc_physics::compute_reception(in, out);
  return make_undef(env);
}

napi_value js_resolve_player_collisions(napi_env env, napi_callback_info info) {
  size_t argc = 4;
  napi_value args[4];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int count = get_int(env, args[1]);
  double* pBuf = get_f64_ptr(env, args[0], static_cast<size_t>(count) * 16);
  const int maxPairs = get_int(env, args[3]);
  double* outPairs = get_f64_ptr(env, args[2], static_cast<size_t>(maxPairs) * 4);
  if (!pBuf || !outPairs) {
    napi_throw_type_error(env, nullptr, "Expected Float64Arrays for resolvePlayerCollisions");
    return nullptr;
  }
  const int hits = fc_physics::resolve_player_collisions(pBuf, count, outPairs, maxPairs);
  napi_value ret;
  napi_create_int32(env, hits, &ret);
  return ret;
}

napi_value js_aim_velocity(napi_env env, napi_callback_info info) {
  size_t argc = 10;
  napi_value args[10];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[9], 6);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=6) for aimVelocity");
    return nullptr;
  }
  fc_physics::aim_velocity(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]),
    get_double(env, args[8]), out
  );
  return make_undef(env);
}

napi_value js_solve_shot(napi_env env, napi_callback_info info) {
  size_t argc = 7;
  napi_value args[7];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[6], 3);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3) for solveShot");
    return nullptr;
  }
  fc_physics::solve_shot(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]), out
  );
  return make_undef(env);
}

napi_value js_predict_goal_cross(napi_env env, napi_callback_info info) {
  size_t argc = 4;
  napi_value args[4];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* bIn = get_f64_ptr(env, args[0], 8);
  double* out = get_f64_ptr(env, args[3], 3);
  if (!bIn || !out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Arrays for predictGoalCross");
    return nullptr;
  }
  const bool hit = fc_physics::predict_goal_cross(bIn, get_double(env, args[1]), get_double(env, args[2]), out);
  napi_value ret;
  napi_get_boolean(env, hit, &ret);
  return ret;
}

napi_value js_predict_trajectory(napi_env env, napi_callback_info info) {
  size_t argc = 8;
  napi_value args[8];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* bIn = get_f64_ptr(env, args[0], 8);
  const int nPts = get_int(env, args[1]);
  const double predDt = get_double(env, args[2]);
  const int sub = get_int(env, args[3]);
  float* outX = get_f32_ptr(env, args[4], static_cast<size_t>(nPts));
  float* outY = get_f32_ptr(env, args[5], static_cast<size_t>(nPts));
  float* outZ = get_f32_ptr(env, args[6], static_cast<size_t>(nPts));
  const int surface = argc >= 8 ? get_int(env, args[7]) : 0;
  if (!bIn || !outX || !outY || !outZ) {
    napi_throw_type_error(env, nullptr, "Expected valid TypedArrays for predictTrajectory");
    return nullptr;
  }
  fc_physics::predict_trajectory(bIn, nPts, predDt, sub, outX, outY, outZ, surface);
  return make_undef(env);
}

// ---------------------------------------------------------------------------
// 20 New C++20 Tactical, Biomechanical & Match Intelligence N-API Exports
// ---------------------------------------------------------------------------

napi_value js_turf_wear_at(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value args[2];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  napi_value ret;
  napi_create_double(env, fc_physics::turf_wear_at(get_double(env, args[0]), get_double(env, args[1])), &ret);
  return ret;
}

napi_value js_eval_pitch_xt(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value args[2];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  napi_value ret;
  napi_create_double(env, fc_physics::eval_pitch_xt(get_double(env, args[0]), get_double(env, args[1])), &ret);
  return ret;
}

napi_value js_eval_shot_xg_pro(napi_env env, napi_callback_info info) {
  size_t argc = 7;
  napi_value args[7];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int oppCount = get_int(env, args[5]);
  double* oppBuf = oppCount > 0 ? get_f64_ptr(env, args[4], static_cast<size_t>(oppCount) * 3) : nullptr;
  double* out = get_f64_ptr(env, args[6], 4);
  if ((oppCount > 0 && !oppBuf) || !out) {
    napi_throw_type_error(env, nullptr, "Expected valid Float64Arrays for evalShotXgPro");
    return nullptr;
  }
  fc_physics::eval_shot_xg_pro(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_int(env, args[3]),
    oppBuf, oppCount, out
  );
  return make_undef(env);
}

napi_value js_eval_pass_lane_tensor(napi_env env, napi_callback_info info) {
  size_t argc = 8;
  napi_value args[8];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int oppCount = get_int(env, args[6]);
  double* oppBuf = oppCount > 0 ? get_f64_ptr(env, args[5], static_cast<size_t>(oppCount) * 4) : nullptr;
  double* out = get_f64_ptr(env, args[7], 3);
  if ((oppCount > 0 && !oppBuf) || !out) {
    napi_throw_type_error(env, nullptr, "Expected valid Float64Arrays for evalPassLaneTensor");
    return nullptr;
  }
  fc_physics::eval_pass_lane_tensor(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), oppBuf, oppCount, out
  );
  return make_undef(env);
}

napi_value js_solve_through_ball_pro(napi_env env, napi_callback_info info) {
  size_t argc = 12;
  napi_value args[12];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int oppCount = get_int(env, args[10]);
  double* oppBuf = oppCount > 0 ? get_f64_ptr(env, args[9], static_cast<size_t>(oppCount) * 4) : nullptr;
  double* out = get_f64_ptr(env, args[11], 5);
  if ((oppCount > 0 && !oppBuf) || !out) {
    napi_throw_type_error(env, nullptr, "Expected valid Float64Arrays for solveThroughBallPro");
    return nullptr;
  }
  const bool ok = fc_physics::solve_through_ball_pro(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_int(env, args[7]),
    get_double(env, args[8]), oppBuf, oppCount, out
  );
  napi_value ret;
  napi_get_boolean(env, ok, &ret);
  return ret;
}

napi_value js_score_support_runs(napi_env env, napi_callback_info info) {
  size_t argc = 12;
  napi_value args[12];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int oppCount = get_int(env, args[10]);
  double* oppBuf = oppCount > 0 ? get_f64_ptr(env, args[9], static_cast<size_t>(oppCount) * 2) : nullptr;
  double* out = get_f64_ptr(env, args[11], 3);
  if ((oppCount > 0 && !oppBuf) || !out) {
    napi_throw_type_error(env, nullptr, "Expected valid Float64Arrays for scoreSupportRuns");
    return nullptr;
  }
  const bool found = fc_physics::score_support_runs(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_int(env, args[7]),
    get_double(env, args[8]), oppBuf, oppCount, out
  );
  napi_value ret;
  napi_get_boolean(env, found, &ret);
  return ret;
}

napi_value js_solve_free_kick_wall(napi_env env, napi_callback_info info) {
  size_t argc = 8;
  napi_value args[8];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[7], 5);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=5) for solveFreeKickWall");
    return nullptr;
  }
  fc_physics::solve_free_kick_wall(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_int(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), out
  );
  return make_undef(env);
}

napi_value js_solve_gk_position_pro(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[8], 4);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4) for solveGkPositionPro");
    return nullptr;
  }
  fc_physics::solve_gk_position_pro(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_int(env, args[3]),
    get_double(env, args[4]), get_bool(env, args[5]),
    get_double(env, args[6]), get_bool(env, args[7]),
    out
  );
  return make_undef(env);
}

napi_value js_solve_gk_save_pro(napi_env env, napi_callback_info info) {
  size_t argc = 14;
  napi_value args[14];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[13], 6);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=6) for solveGkSavePro");
    return nullptr;
  }
  fc_physics::solve_gk_save_pro(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]),
    get_double(env, args[8]), get_double(env, args[9]),
    get_int(env, args[10]), get_double(env, args[11]),
    get_double(env, args[12]), out
  );
  return make_undef(env);
}

napi_value js_solve_tackle_duel_pro(napi_env env, napi_callback_info info) {
  size_t argc = 20;
  napi_value args[20];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[19], 4);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4) for solveTackleDuelPro");
    return nullptr;
  }
  fc_physics::solve_tackle_duel_pro(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_bool(env, args[6]), get_bool(env, args[7]),
    get_bool(env, args[8]), get_bool(env, args[9]),
    get_bool(env, args[10]), get_double(env, args[11]),
    get_double(env, args[12]), get_bool(env, args[13]),
    get_bool(env, args[14]), get_bool(env, args[15]),
    get_double(env, args[16]), get_double(env, args[17]),
    get_double(env, args[18]), out
  );
  return make_undef(env);
}

napi_value js_solve_shoulder_duel(napi_env env, napi_callback_info info) {
  size_t argc = 14;
  napi_value args[14];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[13], 5);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=5) for solveShoulderDuel");
    return nullptr;
  }
  fc_physics::solve_shoulder_duel(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]),
    get_double(env, args[8]), get_double(env, args[9]),
    get_bool(env, args[10]), get_bool(env, args[11]),
    get_bool(env, args[12]), out
  );
  return make_undef(env);
}

napi_value js_solve_aerial_duel_pro(napi_env env, napi_callback_info info) {
  size_t argc = 11;
  napi_value args[11];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[10], 2);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=2) for solveAerialDuelPro");
    return nullptr;
  }
  fc_physics::solve_aerial_duel_pro(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_bool(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]),
    get_double(env, args[8]), get_bool(env, args[9]),
    out
  );
  return make_undef(env);
}

napi_value js_solve_first_touch_pro(napi_env env, napi_callback_info info) {
  size_t argc = 14;
  napi_value args[14];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[13], 3);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3) for solveFirstTouchPro");
    return nullptr;
  }
  fc_physics::solve_first_touch_pro(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]),
    get_bool(env, args[8]), get_bool(env, args[9]),
    get_bool(env, args[10]), get_bool(env, args[11]),
    get_bool(env, args[12]), out
  );
  return make_undef(env);
}

napi_value js_eval_pressing_trap(napi_env env, napi_callback_info info) {
  size_t argc = 10;
  napi_value args[10];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[9], 3);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3) for evalPressingTrap");
    return nullptr;
  }
  fc_physics::eval_pressing_trap(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_bool(env, args[7]),
    get_bool(env, args[8]), out
  );
  return make_undef(env);
}

napi_value js_solve_locomotion_traction(napi_env env, napi_callback_info info) {
  size_t argc = 13;
  napi_value args[13];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[12], 5);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=5) for solveLocomotionTraction");
    return nullptr;
  }
  fc_physics::solve_locomotion_traction(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]),
    get_double(env, args[8]), get_bool(env, args[9]),
    get_bool(env, args[10]), get_double(env, args[11]), out
  );
  return make_undef(env);
}

napi_value js_eval_match_nerves(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int oppCount = get_int(env, args[7]);
  double* oppBuf = oppCount > 0 ? get_f64_ptr(env, args[6], static_cast<size_t>(oppCount) * 2) : nullptr;
  double* out = get_f64_ptr(env, args[8], 2);
  if ((oppCount > 0 && !oppBuf) || !out) {
    napi_throw_type_error(env, nullptr, "Expected valid Float64Arrays for evalMatchNerves");
    return nullptr;
  }
  fc_physics::eval_match_nerves(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_int(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    oppBuf, oppCount, out
  );
  return make_undef(env);
}

napi_value js_eval_fatigue_step(napi_env env, napi_callback_info info) {
  size_t argc = 8;
  napi_value args[8];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[7], 3);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3) for evalFatigueStep");
    return nullptr;
  }
  fc_physics::eval_fatigue_step(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_bool(env, args[5]),
    get_double(env, args[6]), out
  );
  return make_undef(env);
}

napi_value js_solve_pass_guidance(napi_env env, napi_callback_info info) {
  size_t argc = 11;
  napi_value args[11];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[10], 3);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3) for solvePassGuidance");
    return nullptr;
  }
  fc_physics::solve_pass_guidance(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]),
    get_double(env, args[8]), get_double(env, args[9]), out
  );
  return make_undef(env);
}

napi_value js_solve_foot_contact_pro(napi_env env, napi_callback_info info) {
  size_t argc = 14;
  napi_value args[14];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[13], 8);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=8) for solveFootContactPro");
    return nullptr;
  }
  fc_physics::solve_foot_contact_pro(
    get_double(env, args[0]), get_double(env, args[1]),
    get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]),
    get_double(env, args[8]), get_double(env, args[9]),
    get_int(env, args[10]), get_double(env, args[11]),
    get_double(env, args[12]), out
  );
  return make_undef(env);
}

napi_value Init(napi_env env, napi_value exports) {
  napi_property_descriptor desc[] = {
    { "stepBall", nullptr, js_step_ball, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "stepBallSubsteps", nullptr, js_step_ball_substeps, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "collideGoal", nullptr, js_collide_goal, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "computeReception", nullptr, js_compute_reception, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "resolvePlayerCollisions", nullptr, js_resolve_player_collisions, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "aimVelocity", nullptr, js_aim_velocity, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveShot", nullptr, js_solve_shot, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "predictGoalCross", nullptr, js_predict_goal_cross, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "predictTrajectory", nullptr, js_predict_trajectory, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "turfWearAt", nullptr, js_turf_wear_at, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalPitchXt", nullptr, js_eval_pitch_xt, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalShotXgPro", nullptr, js_eval_shot_xg_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalPassLaneTensor", nullptr, js_eval_pass_lane_tensor, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveThroughBallPro", nullptr, js_solve_through_ball_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "scoreSupportRuns", nullptr, js_score_support_runs, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveFreeKickWall", nullptr, js_solve_free_kick_wall, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveGkPositionPro", nullptr, js_solve_gk_position_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveGkSavePro", nullptr, js_solve_gk_save_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveTackleDuelPro", nullptr, js_solve_tackle_duel_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveShoulderDuel", nullptr, js_solve_shoulder_duel, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveAerialDuelPro", nullptr, js_solve_aerial_duel_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveFirstTouchPro", nullptr, js_solve_first_touch_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalPressingTrap", nullptr, js_eval_pressing_trap, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveLocomotionTraction", nullptr, js_solve_locomotion_traction, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalMatchNerves", nullptr, js_eval_match_nerves, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalFatigueStep", nullptr, js_eval_fatigue_step, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solvePassGuidance", nullptr, js_solve_pass_guidance, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveFootContactPro", nullptr, js_solve_foot_contact_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
  };
  napi_define_properties(env, exports, sizeof(desc) / sizeof(desc[0]), desc);
  return exports;
}

} // namespace

NAPI_MODULE(NODE_GYP_MODULE_NAME, Init)
