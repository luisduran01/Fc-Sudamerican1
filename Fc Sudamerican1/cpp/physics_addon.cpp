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
  size_t inLen = 0, outLen = 0;
  double* in = get_f64_ptr(env, args[0], 14, &inLen);
  double* out = get_f64_ptr(env, args[1], 8, &outLen);
  if (!in || !out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Arrays for computeReception");
    return nullptr;
  }
  fc_physics::compute_reception(in, out, static_cast<int>(inLen), static_cast<int>(outLen));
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
  size_t argc = 21;
  napi_value args[21];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  if (argc < 20) {
    napi_throw_type_error(env, nullptr, "Expected >=20 arguments for solveTackleDuelPro");
    return nullptr;
  }
  double* out = get_f64_ptr(env, args[19], 4);
  if (!out) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4) for solveTackleDuelPro");
    return nullptr;
  }
  const int surfaceCode = (argc >= 21) ? get_int(env, args[20]) : 0;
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
    get_double(env, args[18]), out, surfaceCode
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

// 21..50 N-API bindings

napi_value js_solve_shot_conversion_pro(napi_env env, napi_callback_info info) {
  size_t argc = 14;
  napi_value args[14];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[13], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_shot_conversion_pro(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]),
    get_double(env, args[9]), get_double(env, args[10]), get_bool(env, args[11]),
    get_bool(env, args[12]), out
  );
  return make_undef(env);
}

napi_value js_eval_offside_trap_timing(napi_env env, napi_callback_info info) {
  size_t argc = 13;
  napi_value args[13];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[12], 3);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3)"); return nullptr; }
  fc_physics::eval_offside_trap_timing(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_bool(env, args[8]),
    get_double(env, args[9]), get_double(env, args[10]), get_double(env, args[11]), out
  );
  return make_undef(env);
}

napi_value js_solve_cross_trajectory_pro(napi_env env, napi_callback_info info) {
  size_t argc = 13;
  napi_value args[13];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[12], 5);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=5)"); return nullptr; }
  fc_physics::solve_cross_trajectory_pro(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_int(env, args[8]),
    get_double(env, args[9]), get_double(env, args[10]), get_int(env, args[11]), out
  );
  return make_undef(env);
}

napi_value js_eval_dribble_evasion_cone(napi_env env, napi_callback_info info) {
  size_t argc = 11;
  napi_value args[11];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int oppCount = get_int(env, args[9]);
  double* oppBuf = oppCount > 0 ? get_f64_ptr(env, args[8], static_cast<size_t>(oppCount) * 4) : nullptr;
  double* out = get_f64_ptr(env, args[10], 4);
  if ((oppCount > 0 && !oppBuf) || !out) { napi_throw_type_error(env, nullptr, "Expected valid Float64Arrays"); return nullptr; }
  fc_physics::eval_dribble_evasion_cone(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), oppBuf, oppCount, out
  );
  return make_undef(env);
}

napi_value js_solve_one_two_wall_pass(napi_env env, napi_callback_info info) {
  size_t argc = 12;
  napi_value args[12];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[11], 5);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=5)"); return nullptr; }
  fc_physics::solve_one_two_wall_pass(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]),
    get_double(env, args[9]), get_double(env, args[10]), out
  );
  return make_undef(env);
}

napi_value js_solve_body_lean_inertia(napi_env env, napi_callback_info info) {
  size_t argc = 11;
  napi_value args[11];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[10], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_body_lean_inertia(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]),
    get_double(env, args[9]), out
  );
  return make_undef(env);
}

napi_value js_eval_advantage_play_pro(napi_env env, napi_callback_info info) {
  size_t argc = 12;
  napi_value args[12];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[11], 3);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3)"); return nullptr; }
  fc_physics::eval_advantage_play_pro(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_int(env, args[7]), get_int(env, args[8]),
    get_double(env, args[9]), get_double(env, args[10]), out
  );
  return make_undef(env);
}

napi_value js_eval_referee_personality_call(napi_env env, napi_callback_info info) {
  size_t argc = 10;
  napi_value args[10];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[9], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::eval_referee_personality_call(
    get_double(env, args[0]), get_double(env, args[1]), get_int(env, args[2]),
    get_double(env, args[3]), get_int(env, args[4]), get_int(env, args[5]),
    get_bool(env, args[6]), get_bool(env, args[7]), get_double(env, args[8]), out
  );
  return make_undef(env);
}

napi_value js_solve_gk_sweeper_intercept(napi_env env, napi_callback_info info) {
  size_t argc = 13;
  napi_value args[13];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[12], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_gk_sweeper_intercept(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]),
    get_double(env, args[9]), get_double(env, args[10]), get_double(env, args[11]), out
  );
  return make_undef(env);
}

napi_value js_solve_gk_distribution_vision(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int mateCount = get_int(env, args[5]);
  double* mateBuf = mateCount > 0 ? get_f64_ptr(env, args[4], static_cast<size_t>(mateCount) * 5) : nullptr;
  double* out = get_f64_ptr(env, args[8], 4);
  if ((mateCount > 0 && !mateBuf) || !out) { napi_throw_type_error(env, nullptr, "Expected valid Float64Arrays"); return nullptr; }
  fc_physics::solve_gk_distribution_vision(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), mateBuf, mateCount,
    get_double(env, args[6]), get_double(env, args[7]), out
  );
  return make_undef(env);
}

napi_value js_solve_corner_routine_pro(napi_env env, napi_callback_info info) {
  size_t argc = 11;
  napi_value args[11];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int mateCount = get_int(env, args[8]);
  double* mateBuf = mateCount > 0 ? get_f64_ptr(env, args[7], static_cast<size_t>(mateCount) * 4) : nullptr;
  double* out = get_f64_ptr(env, args[10], 5);
  if ((mateCount > 0 && !mateBuf) || !out) { napi_throw_type_error(env, nullptr, "Expected valid Float64Arrays"); return nullptr; }
  fc_physics::solve_corner_routine_pro(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_int(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), mateBuf, mateCount, get_double(env, args[9]), out
  );
  return make_undef(env);
}

napi_value js_solve_penalty_mindgame(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[8], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_penalty_mindgame(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_bool(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), out
  );
  return make_undef(env);
}

napi_value js_eval_counter_attack_trigger(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[8], 3);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3)"); return nullptr; }
  fc_physics::eval_counter_attack_trigger(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_int(env, args[3]), get_int(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), out
  );
  return make_undef(env);
}

napi_value js_solve_defensive_compactness(napi_env env, napi_callback_info info) {
  size_t argc = 10;
  napi_value args[10];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[9], 3);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3)"); return nullptr; }
  fc_physics::solve_defensive_compactness(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]), out
  );
  return make_undef(env);
}

napi_value js_eval_man_marking_shadow(napi_env env, napi_callback_info info) {
  size_t argc = 10;
  napi_value args[10];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[9], 3);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3)"); return nullptr; }
  fc_physics::eval_man_marking_shadow(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]), out
  );
  return make_undef(env);
}

napi_value js_solve_header_redirect_pro(napi_env env, napi_callback_info info) {
  size_t argc = 12;
  napi_value args[12];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  if (argc < 10) { napi_throw_type_error(env, nullptr, "Expected at least 10 arguments"); return nullptr; }
  double* out = get_f64_ptr(env, args[9], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  const double impactRelY = (argc >= 11) ? get_double(env, args[10]) : 0.0;
  const double jumpBoost = (argc >= 12) ? get_double(env, args[11]) : 1.0;
  fc_physics::solve_header_redirect_pro(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]), out,
    impactRelY, jumpBoost
  );
  return make_undef(env);
}

napi_value js_solve_volley_halfvolley_pro(napi_env env, napi_callback_info info) {
  size_t argc = 8;
  napi_value args[8];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[7], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_volley_halfvolley_pro(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), out
  );
  return make_undef(env);
}

napi_value js_solve_shielding_pivot_pro(napi_env env, napi_callback_info info) {
  size_t argc = 10;
  napi_value args[10];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[9], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_shielding_pivot_pro(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]), out
  );
  return make_undef(env);
}

napi_value js_eval_skill_move_outcome(napi_env env, napi_callback_info info) {
  size_t argc = 12;
  napi_value args[12];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[11], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::eval_skill_move_outcome(
    get_int(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]),
    get_double(env, args[9]), get_double(env, args[10]), out
  );
  return make_undef(env);
}

napi_value js_eval_stamina_recovery_budget(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[8], 3);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3)"); return nullptr; }
  fc_physics::eval_stamina_recovery_budget(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_int(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_bool(env, args[6]), get_bool(env, args[7]), out
  );
  return make_undef(env);
}

napi_value js_eval_crowd_momentum_wave(napi_env env, napi_callback_info info) {
  size_t argc = 7;
  napi_value args[7];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[6], 3);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=3)"); return nullptr; }
  fc_physics::eval_crowd_momentum_wave(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_int(env, args[4]), get_double(env, args[5]), out
  );
  return make_undef(env);
}

napi_value js_solve_weather_ball_aero(napi_env env, napi_callback_info info) {
  size_t argc = 7;
  napi_value args[7];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[6], 5);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=5)"); return nullptr; }
  fc_physics::solve_weather_ball_aero(
    get_int(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]), out
  );
  return make_undef(env);
}

napi_value js_eval_gk_wall_coord(napi_env env, napi_callback_info info) {
  size_t argc = 7;
  napi_value args[7];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[6], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::eval_gk_wall_coord(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_int(env, args[4]), get_double(env, args[5]), out
  );
  return make_undef(env);
}

napi_value js_solve_throw_in_tactics(napi_env env, napi_callback_info info) {
  size_t argc = 7;
  napi_value args[7];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int mateCount = get_int(env, args[4]);
  double* mateBuf = mateCount > 0 ? get_f64_ptr(env, args[3], static_cast<size_t>(mateCount) * 4) : nullptr;
  double* out = get_f64_ptr(env, args[6], 4);
  if ((mateCount > 0 && !mateBuf) || !out) { napi_throw_type_error(env, nullptr, "Expected valid Float64Arrays"); return nullptr; }
  fc_physics::solve_throw_in_tactics(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    mateBuf, mateCount, get_double(env, args[5]), out
  );
  return make_undef(env);
}

napi_value js_solve_clearance_safety_pro(napi_env env, napi_callback_info info) {
  size_t argc = 8;
  napi_value args[8];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int oppCount = get_int(env, args[5]);
  double* oppBuf = oppCount > 0 ? get_f64_ptr(env, args[4], static_cast<size_t>(oppCount) * 2) : nullptr;
  double* out = get_f64_ptr(env, args[7], 4);
  if ((oppCount > 0 && !oppBuf) || !out) { napi_throw_type_error(env, nullptr, "Expected valid Float64Arrays"); return nullptr; }
  fc_physics::solve_clearance_safety_pro(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), oppBuf, oppCount, get_double(env, args[6]), out
  );
  return make_undef(env);
}

napi_value js_eval_switch_player_priority(napi_env env, napi_callback_info info) {
  size_t argc = 12;
  napi_value args[12];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[11], 2);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=2)"); return nullptr; }
  fc_physics::eval_switch_player_priority(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]),
    get_double(env, args[9]), get_bool(env, args[10]), out
  );
  return make_undef(env);
}

napi_value js_eval_tactical_tempo_shift(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[8], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::eval_tactical_tempo_shift(
    get_double(env, args[0]), get_int(env, args[1]), get_int(env, args[2]),
    get_int(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), out
  );
  return make_undef(env);
}

napi_value js_solve_injury_time_urgency(napi_env env, napi_callback_info info) {
  size_t argc = 7;
  napi_value args[7];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[6], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_injury_time_urgency(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_int(env, args[3]), get_bool(env, args[4]), get_double(env, args[5]), out
  );
  return make_undef(env);
}

napi_value js_eval_net_ripples_impulse(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[8], 4);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::eval_net_ripples_impulse(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), out
  );
  return make_undef(env);
}

napi_value js_solve_ball_spin_recovery(napi_env env, napi_callback_info info) {
  size_t argc = 10;
  napi_value args[10];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out = get_f64_ptr(env, args[9], 6);
  if (!out) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=6)"); return nullptr; }
  fc_physics::solve_ball_spin_recovery(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]), out
  );
  return make_undef(env);
}

napi_value js_solve_locomotion_gait_pro(napi_env env, napi_callback_info info) {
  size_t argc = 19;
  napi_value args[19];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out32 = get_f64_ptr(env, args[17], 32);
  double* extra4 = get_f64_ptr(env, args[18], 4);
  if (!out32 || !extra4) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=32) & Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_locomotion_gait_pro(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]), get_double(env, args[6]),
    get_double(env, args[7]), get_double(env, args[8]), get_double(env, args[9]),
    get_double(env, args[10]), get_double(env, args[11]),
    get_bool(env, args[12]), get_bool(env, args[13]), get_bool(env, args[14]), get_bool(env, args[15]), get_bool(env, args[16]),
    out32, extra4
  );
  return make_undef(env);
}

napi_value js_solve_jump_airborne_pro(napi_env env, napi_callback_info info) {
  size_t argc = 6;
  napi_value args[6];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out32 = get_f64_ptr(env, args[4], 32);
  double* extra4 = get_f64_ptr(env, args[5], 4);
  if (!out32 || !extra4) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=32) & Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_jump_airborne_pro(
    get_double(env, args[0]), get_int(env, args[1]), get_int(env, args[2]), get_double(env, args[3]),
    out32, extra4
  );
  return make_undef(env);
}

napi_value js_solve_kick_biomechanics_pro(napi_env env, napi_callback_info info) {
  size_t argc = 6;
  napi_value args[6];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out32 = get_f64_ptr(env, args[4], 32);
  double* extra4 = get_f64_ptr(env, args[5], 4);
  if (!out32 || !extra4) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=32) & Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_kick_biomechanics_pro(
    get_double(env, args[0]), get_int(env, args[1]), get_int(env, args[2]), get_double(env, args[3]),
    out32, extra4
  );
  return make_undef(env);
}

napi_value js_solve_pass_kinematics_pro(napi_env env, napi_callback_info info) {
  size_t argc = 6;
  napi_value args[6];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out32 = get_f64_ptr(env, args[4], 32);
  double* extra4 = get_f64_ptr(env, args[5], 4);
  if (!out32 || !extra4) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=32) & Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_pass_kinematics_pro(
    get_double(env, args[0]), get_int(env, args[1]), get_int(env, args[2]), get_double(env, args[3]),
    out32, extra4
  );
  return make_undef(env);
}

napi_value js_solve_tackle_kinematics_pro(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out32 = get_f64_ptr(env, args[7], 32);
  double* extra4 = get_f64_ptr(env, args[8], 4);
  if (!out32 || !extra4) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=32) & Float64Array(>=4)"); return nullptr; }
  fc_physics::solve_tackle_kinematics_pro(
    get_double(env, args[0]), get_int(env, args[1]), get_int(env, args[2]), get_int(env, args[3]),
    get_int(env, args[4]), get_double(env, args[5]), get_double(env, args[6]),
    out32, extra4
  );
  return make_undef(env);
}

napi_value js_solve_limb_spring_ik_pro(napi_env env, napi_callback_info info) {
  size_t argc = 17;
  napi_value args[17];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const double* target32 = get_f64_ptr(env, args[0], 32);
  double* state32 = get_f64_ptr(env, args[1], 32);
  double* spring16 = get_f64_ptr(env, args[2], 16);
  const double* extra4 = get_f64_ptr(env, args[3], 4);
  double* out32 = get_f64_ptr(env, args[15], 32);
  double* ikOut4 = get_f64_ptr(env, args[16], 4);
  if (!target32 || !state32 || !spring16 || !extra4 || !out32 || !ikOut4) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array pose/spring/IK buffers");
    return nullptr;
  }
  fc_physics::solve_limb_spring_ik_pro(
    target32, state32, spring16, extra4,
    get_double(env, args[4]), get_double(env, args[5]),
    get_int(env, args[6]), get_int(env, args[7]), get_int(env, args[8]),
    get_bool(env, args[9]), get_double(env, args[10]), get_double(env, args[11]),
    get_int(env, args[12]), get_double(env, args[13]), get_bool(env, args[14]),
    out32, ikOut4
  );
  return make_undef(env);
}

napi_value js_solve_ball_deformation_bounce(napi_env env, napi_callback_info info) {
  size_t argc = 12;
  napi_value args[12];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out6 = get_f64_ptr(env, args[11], 6);
  if (!out6) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=6)"); return nullptr; }
  fc_physics::solve_ball_deformation_bounce(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]),
    get_double(env, args[9]), get_bool(env, args[10]), out6
  );
  return make_undef(env);
}

napi_value js_solve_aero_knuckle_drag(napi_env env, napi_callback_info info) {
  size_t argc = 14;
  napi_value args[14];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out6 = get_f64_ptr(env, args[13], 6);
  if (!out6) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=6)"); return nullptr; }
  fc_physics::solve_aero_knuckle_drag(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]),
    get_double(env, args[9]), get_double(env, args[10]), get_double(env, args[11]),
    get_double(env, args[12]), out6
  );
  return make_undef(env);
}

napi_value js_solve_multi_body_impulse_pro(napi_env env, napi_callback_info info) {
  size_t argc = 5;
  napi_value args[5];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  const int count = get_int(env, args[1]);
  const int stride = argc >= 3 ? get_int(env, args[2]) : 16;
  const int iters = argc >= 4 ? get_int(env, args[3]) : 3;
  const double dt = argc >= 5 ? get_double(env, args[4]) : 0.016667;
  double* pBuf = get_f64_ptr(env, args[0], static_cast<size_t>(count > 0 ? count * stride : 1));
  if (!pBuf) { napi_throw_type_error(env, nullptr, "Expected Float64Array player buffer"); return nullptr; }
  const int contacts = fc_physics::solve_multi_body_impulse_pro(pBuf, count, stride, iters, dt);
  napi_value ret;
  napi_create_int32(env, contacts, &ret);
  return ret;
}

napi_value js_solve_gk_deflection_reaction(napi_env env, napi_callback_info info) {
  size_t argc = 16;
  napi_value args[16];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out5 = get_f64_ptr(env, args[15], 5);
  if (!out5) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=5)"); return nullptr; }
  fc_physics::solve_gk_deflection_reaction(
    get_double(env, args[0]), get_double(env, args[1]), get_bool(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_bool(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]),
    get_double(env, args[9]), get_double(env, args[10]), get_double(env, args[11]),
    get_double(env, args[12]), get_double(env, args[13]), get_double(env, args[14]),
    out5
  );
  return make_undef(env);
}

napi_value js_solve_hybrid_anim_impulse(napi_env env, napi_callback_info info) {
  size_t argc = 9;
  napi_value args[9];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out7 = get_f64_ptr(env, args[8], 7);
  if (!out7) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=7)"); return nullptr; }
  fc_physics::solve_hybrid_anim_impulse(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]), get_double(env, args[6]), get_double(env, args[7]),
    out7
  );
  return make_undef(env);
}

napi_value js_solve_ball_limb_collision_pro(napi_env env, napi_callback_info info) {
  size_t argc = 23;
  napi_value args[23];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out11 = get_f64_ptr(env, args[22], 11);
  if (!out11) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=11)"); return nullptr; }
  const int hit = fc_physics::solve_ball_limb_collision_pro(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]), get_double(env, args[5]),
    get_double(env, args[6]), get_double(env, args[7]), get_double(env, args[8]),
    get_double(env, args[9]), get_double(env, args[10]), get_double(env, args[11]),
    get_double(env, args[12]), get_double(env, args[13]), get_double(env, args[14]), get_double(env, args[15]),
    get_double(env, args[16]), get_double(env, args[17]), get_double(env, args[18]),
    get_double(env, args[19]), get_bool(env, args[20]), get_double(env, args[21]),
    out11
  );
  napi_value ret;
  napi_create_int32(env, hit, &ret);
  return ret;
}

napi_value js_solve_player_biomechanics_pro(napi_env env, napi_callback_info info) {
  size_t argc = 16;
  napi_value args[16];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out7 = get_f64_ptr(env, args[15], 7);
  if (!out7) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=7)"); return nullptr; }
  fc_physics::solve_player_biomechanics_pro(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]), get_double(env, args[6]),
    get_double(env, args[7]), get_double(env, args[8]), get_double(env, args[9]), get_double(env, args[10]),
    get_double(env, args[11]), get_bool(env, args[12]), get_int(env, args[13]), get_double(env, args[14]),
    out7
  );
  return make_undef(env);
}

napi_value js_eval_dynamic_turf_friction(napi_env env, napi_callback_info info) {
  size_t argc = 10;
  napi_value args[10];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out5 = get_f64_ptr(env, args[9], 5);
  if (!out5) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=5)"); return nullptr; }
  fc_physics::eval_dynamic_turf_friction(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]), get_double(env, args[3]),
    get_double(env, args[4]), get_double(env, args[5]), get_double(env, args[6]), get_double(env, args[7]),
    get_bool(env, args[8]), out5
  );
  return make_undef(env);
}

napi_value js_eval_physics_ai_decision(napi_env env, napi_callback_info info) {
  size_t argc = 11;
  napi_value args[11];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* out4 = get_f64_ptr(env, args[10], 4);
  if (!out4) { napi_throw_type_error(env, nullptr, "Expected Float64Array(>=4)"); return nullptr; }
  fc_physics::eval_physics_ai_decision(
    get_double(env, args[0]), get_double(env, args[1]), get_double(env, args[2]),
    get_double(env, args[3]), get_double(env, args[4]),
    get_double(env, args[5]), get_double(env, args[6]), get_double(env, args[7]),
    get_double(env, args[8]), get_double(env, args[9]),
    out4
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
    { "solveShotConversionPro", nullptr, js_solve_shot_conversion_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalOffsideTrapTiming", nullptr, js_eval_offside_trap_timing, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveCrossTrajectoryPro", nullptr, js_solve_cross_trajectory_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalDribbleEvasionCone", nullptr, js_eval_dribble_evasion_cone, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveOneTwoWallPass", nullptr, js_solve_one_two_wall_pass, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveBodyLeanInertia", nullptr, js_solve_body_lean_inertia, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalAdvantagePlayPro", nullptr, js_eval_advantage_play_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalRefereePersonalityCall", nullptr, js_eval_referee_personality_call, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveGkSweeperIntercept", nullptr, js_solve_gk_sweeper_intercept, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveGkDistributionVision", nullptr, js_solve_gk_distribution_vision, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveCornerRoutinePro", nullptr, js_solve_corner_routine_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solvePenaltyMindgame", nullptr, js_solve_penalty_mindgame, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalCounterAttackTrigger", nullptr, js_eval_counter_attack_trigger, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveDefensiveCompactness", nullptr, js_solve_defensive_compactness, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalManMarkingShadow", nullptr, js_eval_man_marking_shadow, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveHeaderRedirectPro", nullptr, js_solve_header_redirect_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveVolleyHalfvolleyPro", nullptr, js_solve_volley_halfvolley_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveShieldingPivotPro", nullptr, js_solve_shielding_pivot_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalSkillMoveOutcome", nullptr, js_eval_skill_move_outcome, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalStaminaRecoveryBudget", nullptr, js_eval_stamina_recovery_budget, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalCrowdMomentumWave", nullptr, js_eval_crowd_momentum_wave, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveWeatherBallAero", nullptr, js_solve_weather_ball_aero, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalGkWallCoord", nullptr, js_eval_gk_wall_coord, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveThrowInTactics", nullptr, js_solve_throw_in_tactics, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveClearanceSafetyPro", nullptr, js_solve_clearance_safety_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalSwitchPlayerPriority", nullptr, js_eval_switch_player_priority, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalTacticalTempoShift", nullptr, js_eval_tactical_tempo_shift, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveInjuryTimeUrgency", nullptr, js_solve_injury_time_urgency, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalNetRipplesImpulse", nullptr, js_eval_net_ripples_impulse, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveBallSpinRecovery", nullptr, js_solve_ball_spin_recovery, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveLocomotionGaitPro", nullptr, js_solve_locomotion_gait_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveJumpAirbornePro", nullptr, js_solve_jump_airborne_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveKickBiomechanicsPro", nullptr, js_solve_kick_biomechanics_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solvePassKinematicsPro", nullptr, js_solve_pass_kinematics_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveTackleKinematicsPro", nullptr, js_solve_tackle_kinematics_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveLimbSpringIkPro", nullptr, js_solve_limb_spring_ik_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveBallDeformationBounce", nullptr, js_solve_ball_deformation_bounce, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveAeroKnuckleDrag", nullptr, js_solve_aero_knuckle_drag, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveMultiBodyImpulsePro", nullptr, js_solve_multi_body_impulse_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveGkDeflectionReaction", nullptr, js_solve_gk_deflection_reaction, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveHybridAnimImpulse", nullptr, js_solve_hybrid_anim_impulse, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solveBallLimbCollisionPro", nullptr, js_solve_ball_limb_collision_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "solvePlayerBiomechanicsPro", nullptr, js_solve_player_biomechanics_pro, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalDynamicTurfFriction", nullptr, js_eval_dynamic_turf_friction, nullptr, nullptr, nullptr, napi_default, nullptr },
    { "evalPhysicsAiDecision", nullptr, js_eval_physics_ai_decision, nullptr, nullptr, nullptr, napi_default, nullptr },
  };
  napi_define_properties(env, exports, sizeof(desc) / sizeof(desc[0]), desc);
  return exports;
}

} // namespace

NAPI_MODULE(NODE_GYP_MODULE_NAME, Init)
