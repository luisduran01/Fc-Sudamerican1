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

inline double* get_f64_ptr(napi_env env, napi_value v, size_t minLen) {
  napi_typedarray_type type;
  size_t len = 0;
  void* data = nullptr;
  napi_value buf;
  size_t offset = 0;
  if (napi_get_typedarray_info(env, v, &type, &len, &data, &buf, &offset) != napi_ok) return nullptr;
  if (type != napi_float64_array || len < minLen) return nullptr;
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

napi_value js_step_ball(napi_env env, napi_callback_info info) {
  size_t argc = 3;
  napi_value args[3];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* buf = get_f64_ptr(env, args[0], 8);
  if (!buf) {
    napi_throw_type_error(env, nullptr, "Expected Float64Array(>=8)");
    return nullptr;
  }
  const double dt = get_double(env, args[1]);
  const int surface = argc >= 3 ? get_int(env, args[2]) : 0;

  fc_physics::BallState s;
  s.x = buf[0]; s.y = buf[1]; s.z = buf[2];
  s.vx = buf[3]; s.vy = buf[4]; s.vz = buf[5];
  s.spinY = buf[6]; s.lift = buf[7];
  const double bounce = fc_physics::step_ball(s, dt, surface);
  buf[0] = s.x; buf[1] = s.y; buf[2] = s.z;
  buf[3] = s.vx; buf[4] = s.vy; buf[5] = s.vz;
  buf[6] = s.spinY; buf[7] = s.lift;

  napi_value ret;
  napi_create_double(env, bounce, &ret);
  return ret;
}

napi_value js_step_ball_substeps(napi_env env, napi_callback_info info) {
  size_t argc = 12;
  napi_value args[12];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* buf = get_f64_ptr(env, args[0], 12);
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
  const double localDragMul = argc >= 11 ? get_double(env, args[11 - 1]) : 1.0;
  const double localRollMul = argc >= 12 ? get_double(env, args[11]) : 1.0;

  fc_physics::step_ball_substeps(buf, nSub, dt, surface, limX, limZ,
                                 windX, windZ, airDensity, localRestMul, localDragMul, localRollMul);

  napi_value undef;
  napi_get_undefined(env, &undef);
  return undef;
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
  napi_value undef;
  napi_get_undefined(env, &undef);
  return undef;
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
  napi_value undef;
  napi_get_undefined(env, &undef);
  return undef;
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
  napi_value undef;
  napi_get_undefined(env, &undef);
  return undef;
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
  size_t argc = 7;
  napi_value args[7];
  napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
  double* bIn = get_f64_ptr(env, args[0], 8);
  const int nPts = get_int(env, args[1]);
  const double predDt = get_double(env, args[2]);
  const int sub = get_int(env, args[3]);
  float* outX = get_f32_ptr(env, args[4], static_cast<size_t>(nPts));
  float* outY = get_f32_ptr(env, args[5], static_cast<size_t>(nPts));
  float* outZ = get_f32_ptr(env, args[6], static_cast<size_t>(nPts));
  if (!bIn || !outX || !outY || !outZ) {
    napi_throw_type_error(env, nullptr, "Expected valid TypedArrays for predictTrajectory");
    return nullptr;
  }
  fc_physics::predict_trajectory(bIn, nPts, predDt, sub, outX, outY, outZ);
  napi_value undef;
  napi_get_undefined(env, &undef);
  return undef;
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
  };
  napi_define_properties(env, exports, sizeof(desc) / sizeof(desc[0]), desc);
  return exports;
}

} // namespace

NAPI_MODULE(NODE_GYP_MODULE_NAME, Init)
