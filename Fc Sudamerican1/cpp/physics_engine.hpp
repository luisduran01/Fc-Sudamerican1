#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <concepts>
#include <cstdint>
#include <numbers>
#include <span>

namespace fc_physics {

template <typename T>
concept RealScalar = std::floating_point<T>;

template <RealScalar T>
[[nodiscard]] constexpr T clamp_val(T v, T lo, T hi) noexcept {
  return v < lo ? lo : (v > hi ? hi : v);
}

template <RealScalar T>
[[nodiscard]] constexpr T lerp_val(T a, T b, T t) noexcept {
  return std::lerp(a, b, clamp_val(t, T{0}, T{1}));
}

[[nodiscard]] inline double ang_diff_c20(double a, double b) noexcept {
  constexpr double PI = std::numbers::pi_v<double>;
  constexpr double TWO_PI = 2.0 * PI;
  double d = std::fmod(b - a + PI, TWO_PI);
  if (d < 0.0) d += TWO_PI;
  return d - PI;
}

struct BallConstants {
  static constexpr double R = 0.11;
  static constexpr double MASS = 0.43;
  static constexpr double INERTIA = (2.0 / 3.0) * MASS * R * R;
  static constexpr double SPIN_RAD = 14.0;
  static constexpr double G = 9.81;
  static constexpr double DRAG = 0.0068;
  static constexpr double REST = 0.54;
  static constexpr double BOUNCE_FRICTION = 0.72;
  static constexpr double ROLL_A = 1.25;
  static constexpr double ROLL_K = 0.115;
  static constexpr double MAGNUS = 0.62;
  static constexpr double MAGNUS_3D = 0.011;
  static constexpr double LIFT = 0.27;
  static constexpr double SPIN_DECAY = 0.44;
  static constexpr double ROLL_CURL = 0.085;
  static constexpr double BOUNCE_SPIN_TRANSFER = 0.24;
  static constexpr double KINETIC_MU = 0.26;
  static constexpr double STATIC_MU = 0.34;
};

struct PitchConstants {
  static constexpr double HL = 52.5;
  static constexpr double HW = 34.0;
  static constexpr double GOAL_HW = 3.66;
  static constexpr double GOAL_H = 2.44;
  static constexpr double GOAL_D = 2.2;
  static constexpr double POST_R = 0.06;
  static constexpr double BOX_D = 16.5;
  static constexpr double BOX_HW = 20.15;
  static constexpr double PEN_SPOT = 11.0;
};

// C++20 compile-time Expected Threat (xT) spatial matrix (12 length zones x 8 width bands)
inline constexpr std::array<std::array<double, 8>, 12> XT_GRID = {{
  {{0.005, 0.006, 0.007, 0.008, 0.008, 0.007, 0.006, 0.005}},
  {{0.007, 0.009, 0.010, 0.011, 0.011, 0.010, 0.009, 0.007}},
  {{0.010, 0.012, 0.014, 0.015, 0.015, 0.014, 0.012, 0.010}},
  {{0.013, 0.016, 0.019, 0.021, 0.021, 0.019, 0.016, 0.013}},
  {{0.017, 0.022, 0.026, 0.029, 0.029, 0.026, 0.022, 0.017}},
  {{0.023, 0.030, 0.036, 0.041, 0.041, 0.036, 0.030, 0.023}},
  {{0.031, 0.041, 0.050, 0.058, 0.058, 0.050, 0.041, 0.031}},
  {{0.042, 0.056, 0.072, 0.086, 0.086, 0.072, 0.056, 0.042}},
  {{0.054, 0.075, 0.104, 0.128, 0.128, 0.104, 0.075, 0.054}},
  {{0.068, 0.098, 0.148, 0.188, 0.188, 0.148, 0.098, 0.068}},
  {{0.076, 0.118, 0.215, 0.295, 0.295, 0.215, 0.118, 0.076}},
  {{0.062, 0.105, 0.280, 0.420, 0.420, 0.280, 0.105, 0.062}}
}};

struct BallState {
  double x = 0.0;
  double y = BallConstants::R;
  double z = 0.0;
  double vx = 0.0;
  double vy = 0.0;
  double vz = 0.0;
  double spinY = 0.0;
  double lift = 0.0;
  double wx = 0.0;
  double wy = 0.0;
  double wz = 0.0;
  int inNet = 0;
  double hit = 0.0;
};

// ---------------------------------------------------------------------------
// 1. Spatial turf wear & 3D Aero / Slip-to-Roll / Knuckleball / Hydroplaning
// ---------------------------------------------------------------------------
[[nodiscard]] inline double turf_wear_at(double x, double z) noexcept {
  const double ax = std::abs(x);
  const double az = std::abs(z);
  double w = 0.0;
  const double dBox = std::hypot(std::max(0.0, ax - (PitchConstants::HL - 5.2)), std::max(0.0, az - 6.8));
  if (dBox < 3.6) w = std::max(w, 0.36 * (1.0 - dBox / 3.6));
  const double dPen = std::hypot(ax - (PitchConstants::HL - PitchConstants::PEN_SPOT), az);
  if (dPen < 1.8) w = std::max(w, 0.28 * (1.0 - dPen / 1.8));
  const double dCtr = std::hypot(x, z);
  if (dCtr < 2.2) w = std::max(w, 0.22 * (1.0 - dCtr / 2.2));
  return w;
}

inline void sync_spin_3d(BallState& s) noexcept {
  const double hs = std::hypot(s.vx, s.vz);
  s.wy = s.spinY * BallConstants::SPIN_RAD;
  if (hs > 0.25 && std::abs(s.lift) > 1e-4) {
    const double ux = s.vx / hs;
    const double uz = s.vz / hs;
    const double wMag = -s.lift * 18.0;
    s.wx = -uz * wMag;
    s.wz = ux * wMag;
  }
}

// Legacy-compatible single-step ball physics upgraded to C++20
inline double step_ball(BallState& s, double dt, int surface,
                        double windX = 0.0, double windZ = 0.0, double airDensity = 1.0,
                        double localRestMul = 1.0, double localDragMul = 1.0, double localRollMul = 1.0) {
  double bounce = 0.0;
  const double baseRollAMul = (surface == 1) ? 0.78 : (surface == 2) ? 1.48 : 1.0;
  const double baseRollKMul = (surface == 1) ? 0.85 : (surface == 2) ? 1.35 : 1.0;
  const double baseRestMul  = (surface == 1) ? 0.92 : (surface == 2) ? 0.78 : 1.0;
  const double baseBFricMul = (surface == 1) ? 1.12 : (surface == 2) ? 0.84 : 1.0;
  const double wear = turf_wear_at(s.x, s.z);
  const double rollAMul = baseRollAMul * std::clamp(localRollMul, 0.82, 1.75) * (1.0 + wear * 0.20);
  const double rollKMul = baseRollKMul * std::clamp(localRollMul, 0.82, 1.60) * (1.0 + wear * 0.16);
  const double restMul  = baseRestMul * std::clamp(localRestMul, 0.62, 1.08) * (1.0 - wear * 0.10);
  const double bFricMul = baseBFricMul * std::clamp(localDragMul, 0.72, 1.08);
  const double rho = std::clamp(airDensity, 0.72, 1.18);
  const double R = BallConstants::R;

  if (s.y <= R + 1e-4 && s.vy == 0.0) {
    const double hs = std::hypot(s.vx, s.vz);
    if (hs > 1e-3) {
      // Slip-to-roll contact friction when horizontal velocity != angular surface velocity
      const double slipX = s.vx - s.wz * R;
      const double slipZ = s.vz + s.wx * R;
      const double slipSp = std::hypot(slipX, slipZ);
      const double mu = BallConstants::KINETIC_MU * ((surface == 1) ? 0.68 : (surface == 2) ? 1.16 : 1.0);
      if (slipSp > 0.35) {
        const double slipFric = std::min(slipSp, mu * BallConstants::G * dt * 1.45);
        const double ux = slipX / slipSp;
        const double uz = slipZ / slipSp;
        s.vx -= ux * slipFric * 0.42;
        s.vz -= uz * slipFric * 0.42;
        const double dw = (slipFric * BallConstants::MASS * R) / BallConstants::INERTIA;
        s.wz += ux * dw * 0.65;
        s.wx -= uz * dw * 0.65;
      }

      const double nhs = std::hypot(s.vx, s.vz);
      if (nhs > 1e-3) {
        const double nh = std::max(0.0, nhs - (BallConstants::ROLL_A * rollAMul + BallConstants::ROLL_K * rollKMul * nhs) * dt);
        const double k = nh / nhs;
        s.vx *= k;
        s.vz *= k;
        const double spinGrip = (surface == 1) ? 0.64 : 1.0;
        const double curl = s.spinY * BallConstants::ROLL_CURL * spinGrip * dt;
        if (std::abs(curl) > 1e-9) {
          const double cs = std::cos(curl), sn = std::sin(curl);
          const double rx = s.vx * cs - s.vz * sn;
          s.vz = s.vx * sn + s.vz * cs;
          s.vx = rx;
        }
      }
      s.wz = s.wz * 0.8 + (s.vx / R) * 0.2;
      s.wx = s.wx * 0.8 - (s.vz / R) * 0.2;
    } else {
      s.vx = 0.0;
      s.vz = 0.0;
      s.wx = 0.0;
      s.wz = 0.0;
    }
    if (hs > 0.25 && (windX != 0.0 || windZ != 0.0)) {
      s.vx += windX * 0.035 * dt;
      s.vz += windZ * 0.035 * dt;
    }
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.y = R;
    s.spinY *= std::exp(-2.8 * dt);
    s.wy = s.spinY * BallConstants::SPIN_RAD;
    s.lift = 0.0;
  } else {
    const double rvx = s.vx - windX;
    const double rvy = s.vy;
    const double rvz = s.vz - windZ;
    const double rsp = std::sqrt(rvx * rvx + rvy * rvy + rvz * rvz);
    // Rotational spin-induced drag (stronger on towering high balls/crosses) + Reynolds drag crisis
    const double totalSpin = std::abs(s.spinY * BallConstants::SPIN_RAD) + std::abs(s.wx) + std::abs(s.wz);
    const double reynolds = (rsp > 18.0) ? (0.89 + 0.11 * std::exp(-(rsp - 18.0) * 0.14)) : (1.0 + std::min(0.10, rsp * 0.002));
    const double spinParam = clamp_val((totalSpin * R) / std::max(1.2, rsp), 0.0, 1.25);
    const double highAltSpinDrag = (s.y > 2.2) ? (1.0 + spinParam * 0.42) : (1.0 + spinParam * 0.22);
    const double drag = BallConstants::DRAG * rho * reynolds * highAltSpinDrag * rsp;
    const double rhs = std::hypot(rvx, rvz);

    // 3D Magnus + vertical lift + low-spin knuckleball flutter on power strikes
    const double magnusScale = BallConstants::MAGNUS * rho * (1.0 + std::min(0.28, rsp * 0.008));
    const double magVert3D = clamp_val(-(s.wz * rvx - s.wx * rvz) * BallConstants::MAGNUS_3D * (s.y > 2.5 ? 0.34 : 0.26), -9.0, 9.0);
    double knuckX = 0.0, knuckY = 0.0, knuckZ = 0.0;
    if (rsp > 22.0 && totalSpin < 4.5 && rhs > 2.0) {
      const double ph = s.x * 0.85 + s.z * 0.65 + s.y * 1.4;
      const double amp = clamp_val((rsp - 22.0) / 10.0, 0.0, 1.0) * (1.0 - totalSpin / 4.5) * 1.85;
      knuckX = (-rvz / rhs) * std::sin(ph * 3.1) * amp;
      knuckZ = (rvx / rhs) * std::sin(ph * 3.1) * amp;
      knuckY = std::cos(ph * 2.4) * amp * 0.55;
    }

    const double ax = -drag * rvx - rvz * s.spinY * magnusScale + knuckX;
    const double az = -drag * rvz + rvx * s.spinY * magnusScale + knuckZ;
    const double ay = -drag * rvy - BallConstants::G + s.lift * BallConstants::LIFT * rho * rhs + magVert3D + knuckY;

    s.vx += ax * dt;
    s.vy += ay * dt;
    s.vz += az * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;

    // Progressive long-distance spin/curl decay coupled to flight speed
    const double distSpinDecay = BallConstants::SPIN_DECAY * (1.0 + std::min(0.65, rsp * 0.022));
    const double d = std::exp(-distSpinDecay * dt);
    s.spinY *= d;
    s.lift *= d;
    s.wx *= d;
    s.wy = s.spinY * BallConstants::SPIN_RAD;
    s.wz *= d;

    if (s.y <= R) {
      s.y = R;
      if (s.vy < 0.0) {
        if (s.vy > -1.3) {
          s.vy = 0.0;
          s.wz = s.vx / R;
          s.wx = -s.vz / R;
        } else {
          bounce = -s.vy;
          const double e = BallConstants::REST * restMul;
          const double jN = BallConstants::MASS * (1.0 + e) * bounce;
          s.vy = bounce * e;

          const double slipX = s.vx - s.wz * R;
          const double slipZ = s.vz + s.wx * R;
          const double slipSp = std::hypot(slipX, slipZ);
          const double mu = (slipSp < 1.2 ? BallConstants::STATIC_MU : BallConstants::KINETIC_MU) *
                            ((surface == 1) ? 0.68 : (surface == 2) ? 1.15 : 1.0);
          const double jTMax = mu * jN;
          const double reqJ = slipSp / (1.0 / BallConstants::MASS + (R * R) / BallConstants::INERTIA);
          const double jT = std::min(jTMax, reqJ * 0.52);
          if (slipSp > 1e-4 && jT > 0.0) {
            const double ux = slipX / slipSp;
            const double uz = slipZ / slipSp;
            s.vx -= (jT / BallConstants::MASS) * ux;
            s.vz -= (jT / BallConstants::MASS) * uz;
            s.wz += (jT * R * ux) / BallConstants::INERTIA;
            s.wx -= (jT * R * uz) / BallConstants::INERTIA;
          }

          const double hsPost = std::hypot(s.vx, s.vz);
          const double hydroSkim = (surface == 1 && hsPost > 14.0) ? 1.07 : 1.0;
          const double fric = clamp_val(BallConstants::BOUNCE_FRICTION * bFricMul * hydroSkim, 0.70, 0.96);
          s.vx *= fric;
          s.vz *= fric;

          if (hsPost > 0.5 && std::abs(s.spinY) > 0.05) {
            const double nx = -s.vz / hsPost;
            const double nz = s.vx / hsPost;
            const double wetBite = (surface == 1) ? 0.45 : 1.0;
            const double kick = s.spinY * BallConstants::BOUNCE_SPIN_TRANSFER * wetBite * std::min(1.6, bounce * 0.22);
            s.vx += nx * kick;
            s.vz += nz * kick;
          }
          if (hsPost > 0.5 && std::abs(s.lift) > 0.03) {
            const double forwardKick = 1.0 - std::clamp(s.lift * 0.14, -0.1, 0.1);
            s.vx *= forwardKick;
            s.vz *= forwardKick;
          }
          s.spinY *= 0.56;
          s.wy = s.spinY * BallConstants::SPIN_RAD;
          s.lift *= 0.34;
        }
      }
    }
  }
  return bounce;
}

// ---------------------------------------------------------------------------
// 2. Swept Continuous Goal-Post / Crossbar & Progressive Net Impact Physics
// ---------------------------------------------------------------------------
[[nodiscard]] inline int collide_goal(BallState& b, double px, double py, double pz) noexcept {
  int ev = 0;
  constexpr double HL = PitchConstants::HL;
  constexpr double GOAL_HW = PitchConstants::GOAL_HW;
  constexpr double GOAL_H = PitchConstants::GOAL_H;
  constexpr double GOAL_D = PitchConstants::GOAL_D;
  constexpr double POST_R = PitchConstants::POST_R;
  constexpr double R = BallConstants::R;

  const double s = b.x >= 0.0 ? 1.0 : -1.0;
  const double gx = s * HL;
  if (std::abs(b.x - gx) > 4.2 && std::abs(px - gx) > 4.2) return 0;
  if (std::abs(b.z) > GOAL_HW + 3.2 && std::abs(pz) > GOAL_HW + 3.2) return 0;
  const double minD = R + POST_R;

  // Exact cylindrical goal-frame reflection (metallic restitution e = 0.78)
  constexpr double POST_REST = 0.78;
  constexpr double POST_FRIC = 0.09;
  const double invE = 1.0 + POST_REST;

  // 1) Top-corner 3D spherical joins where vertical post meets crossbar
  for (int k = -1; k <= 1; k += 2) {
    const double cz = k * GOAL_HW;
    const double dx = b.x - gx, dy = b.y - GOAL_H, dz = b.z - cz;
    const double d = std::sqrt(dx * dx + dy * dy + dz * dz);
    if (d < minD && d > 1e-6 && (b.y >= GOAL_H - POST_R * 0.5 || std::abs(b.z) >= GOAL_HW - POST_R * 0.5)) {
      const double nx = dx / d, ny = dy / d, nz = dz / d;
      const double vn = b.vx * nx + b.vy * ny + b.vz * nz;
      if (vn < 0.0) {
        const double vtx = b.vx - vn * nx;
        const double vty = b.vy - vn * ny;
        const double vtz = b.vz - vn * nz;
        b.vx = vtx * (1.0 - POST_FRIC) + (vn - invE * vn) * nx;
        b.vy = vty * (1.0 - POST_FRIC) + (vn - invE * vn) * ny;
        b.vz = vtz * (1.0 - POST_FRIC) + (vn - invE * vn) * nz;
        b.spinY = std::clamp(b.spinY * 0.35 + (vtz * nx - vtx * nz) * 0.05, -1.8, 1.8);
        b.wy = b.spinY * BallConstants::SPIN_RAD;
        b.lift = std::clamp(b.lift * 0.25 - vty * 0.02, -0.35, 0.35);
        b.hit = -vn;
        ev = 2;
      }
      b.x = gx + nx * minD;
      b.y = GOAL_H + ny * minD;
      b.z = cz + nz * minD;
    }
  }

  // 2) Swept vertical posts (cylindrical normal in X-Z plane)
  if (b.y < GOAL_H + POST_R || py < GOAL_H + POST_R) {
    const double segX = b.x - px;
    const double segZ = b.z - pz;
    const double segLen2 = segX * segX + segZ * segZ;
    for (int k = -1; k <= 1; k += 2) {
      const double cz = k * GOAL_HW;
      double t = 1.0;
      if (segLen2 > 1e-9) {
        t = clamp_val(((gx - px) * segX + (cz - pz) * segZ) / segLen2, 0.0, 1.0);
      }
      const double cx = px + segX * t;
      const double czAt = pz + segZ * t;
      const double cyAt = lerp_val(py, b.y, t);
      if (cyAt < GOAL_H) {
        const double dx = cx - gx;
        const double dz = czAt - cz;
        const double d = std::hypot(dx, dz);
        if (d < minD && d > 1e-6) {
          const double nx = dx / d, nz = dz / d;
          const double vn = b.vx * nx + b.vz * nz;
          if (vn < 0.0) {
            const double vt = b.vx * (-nz) + b.vz * nx;
            b.vx -= invE * vn * nx + POST_FRIC * vt * (-nz);
            b.vz -= invE * vn * nz + POST_FRIC * vt * nx;
            b.vy *= 0.96;
            b.spinY = std::clamp(b.spinY * 0.36 + vt * 0.062, -1.8, 1.8);
            b.wy = b.spinY * BallConstants::SPIN_RAD;
            b.lift *= 0.30;
            b.hit = -vn;
            ev = 1;
          }
          b.x = gx + nx * minD;
          b.z = cz + nz * minD;
        }
      }
    }
  }

  // 3) Swept horizontal crossbar (cylindrical normal in X-Y plane)
  if (std::abs(b.z) < GOAL_HW + POST_R || std::abs(pz) < GOAL_HW + POST_R) {
    const double segX = b.x - px;
    const double segY = b.y - py;
    const double segLen2 = segX * segX + segY * segY;
    double t = 1.0;
    if (segLen2 > 1e-9) {
      t = clamp_val(((gx - px) * segX + (GOAL_H - py) * segY) / segLen2, 0.0, 1.0);
    }
    const double cx = px + segX * t;
    const double cy = py + segY * t;
    const double cz = lerp_val(pz, b.z, t);
    if (std::abs(cz) < GOAL_HW) {
      const double dx = cx - gx;
      const double dy = cy - GOAL_H;
      const double d = std::hypot(dx, dy);
      if (d < minD && d > 1e-6) {
        const double nx = dx / d, ny = dy / d;
        const double vn = b.vx * nx + b.vy * ny;
        if (vn < 0.0) {
          const double vt = b.vx * (-ny) + b.vy * nx;
          // Differentiate underside/inside crossbar hits (downward bounce) vs outside/top deflection
          const bool underside = ny < -0.22;
          const double barInvE = underside ? 1.72 : 1.80;
          const double barFric = underside ? 0.11 : 0.08;
          b.vx -= barInvE * vn * nx + barFric * vt * (-ny);
          b.vy -= barInvE * vn * ny + barFric * vt * nx;
          if (underside) {
            // Underside graze adds slight inward/downward snap toward goal line
            b.vy = std::min(b.vy, -std::max(2.2, std::abs(vn) * 0.58));
            b.vx += s * std::max(0.0, s * b.vx * 0.08);
          }
          b.vz *= 0.96;
          b.spinY *= 0.40;
          b.wy = b.spinY * BallConstants::SPIN_RAD;
          b.lift = std::clamp(b.lift * 0.24 - vt * (underside ? 0.042 : 0.028), -0.44, 0.44);
          b.hit = -vn;
          ev = 2;
        }
        b.x = gx + nx * minD;
        b.y = GOAL_H + ny * minD;
      }
    }
  }

  // Progressive energy-absorbing net collision
  const double depth = s * (b.x - gx);
  const double pdepth = s * (px - gx);
  const int si = static_cast<int>(s);
  if (b.inNet == si) {
    if (depth > GOAL_D - R) {
      b.x = gx + s * (GOAL_D - R);
      if (s * b.vx > 0.0) {
        b.hit = std::abs(b.vx);
        b.vx *= -0.10;
        b.vy *= 0.42;
        b.vz *= 0.34;
        b.spinY *= 0.3;
        ev = 3;
      }
    }
    if (std::abs(b.z) > GOAL_HW - R) {
      const double k = b.z > 0.0 ? 1.0 : -1.0;
      b.z = k * (GOAL_HW - R);
      if (b.vz * k > 0.0) {
        b.hit = std::abs(b.vz);
        b.vz *= -0.10;
        b.vx *= 0.34;
        ev = 3;
      }
    }
    if (b.y > GOAL_H - R) {
      b.y = GOAL_H - R;
      if (b.vy > 0.0) {
        b.hit = std::abs(b.vy);
        b.vy *= -0.10;
        ev = 3;
      }
    }
    if (depth < -0.4) b.inNet = 0;
  } else if (depth > 0.0 && depth < GOAL_D && std::abs(b.z) < GOAL_HW && b.y < GOAL_H) {
    if (pdepth <= 0.0) {
      b.inNet = si;
    } else if (std::abs(pz) >= GOAL_HW) {
      const double k = pz > 0.0 ? 1.0 : -1.0;
      b.z = k * (GOAL_HW + R);
      b.vz = -b.vz * 0.2;
      b.vx *= 0.5;
      ev = 3;
    } else if (py >= GOAL_H) {
      b.y = GOAL_H + R;
      b.vy = std::abs(b.vy) * 0.2;
      b.vx *= 0.6;
      b.vz *= 0.6;
      ev = 3;
    } else {
      b.x = gx + s * (GOAL_D + R);
      b.vx = -b.vx * 0.2;
      ev = 3;
    }
  }
  return ev;
}

// stateBuf: [0:x, 1:y, 2:z, 3:vx, 4:vy, 5:vz, 6:spinY, 7:lift, 8:inNet, 9:hit, 10:goalEv, 11:maxBounce, 12:wx, 13:wy, 14:wz]
// Supports >=12 buffers cleanly (backward compatible with 12-element and 15-element buffers).
inline void step_ball_substeps(double* buf, int bufLen, int nSub, double dt, int surface, double limX, double limZ,
                               double windX = 0.0, double windZ = 0.0, double airDensity = 1.0,
                               double localRestMul = 1.0, double localDragMul = 1.0, double localRollMul = 1.0) {
  BallState s;
  s.x = buf[0]; s.y = buf[1]; s.z = buf[2];
  s.vx = buf[3]; s.vy = buf[4]; s.vz = buf[5];
  s.spinY = buf[6]; s.lift = buf[7];
  s.inNet = static_cast<int>(buf[8]);
  s.hit = 0.0;
  if (bufLen >= 15) {
    s.wx = buf[12];
    s.wy = buf[13];
    s.wz = buf[14];
  } else {
    sync_spin_3d(s);
  }

  int lastEv = 0;
  double maxHit = 0.0;
  double maxBounce = 0.0;
  const double h = dt / std::max(1, nSub);

  for (int i = 0; i < nSub; ++i) {
    const double px = s.x, py = s.y, pz = s.z;
    const double bounce = step_ball(s, h, surface, windX, windZ, airDensity, localRestMul, localDragMul, localRollMul);
    if (bounce > maxBounce) maxBounce = bounce;
    const int g = collide_goal(s, px, py, pz);
    if (g > 0) {
      lastEv = g;
      if (s.hit > maxHit) maxHit = s.hit;
    }
    if (std::abs(s.x) > limX && s.y < 1.1 && s.inNet == 0) {
      const double sgn = s.x >= 0.0 ? 1.0 : -1.0;
      s.x = sgn * limX;
      if (s.vx * sgn > 0.0) {
        s.vx *= -0.42;
        s.vz *= 0.88;
        s.spinY = std::clamp(s.spinY - sgn * s.vz * 0.04, -1.6, 1.6);
        s.wy = s.spinY * BallConstants::SPIN_RAD;
        s.lift *= 0.25;
      }
    }
    if (std::abs(s.z) > limZ && s.y < 1.1) {
      const double sgn = s.z >= 0.0 ? 1.0 : -1.0;
      s.z = sgn * limZ;
      if (s.vz * sgn > 0.0) {
        s.vz *= -0.42;
        s.vx *= 0.88;
        s.spinY = std::clamp(s.spinY + sgn * s.vx * 0.04, -1.6, 1.6);
        s.wy = s.spinY * BallConstants::SPIN_RAD;
        s.lift *= 0.25;
      }
    }
  }

  buf[0] = s.x; buf[1] = s.y; buf[2] = s.z;
  buf[3] = s.vx; buf[4] = s.vy; buf[5] = s.vz;
  buf[6] = s.spinY; buf[7] = s.lift;
  buf[8] = static_cast<double>(s.inNet);
  buf[9] = maxHit;
  buf[10] = static_cast<double>(lastEv);
  buf[11] = maxBounce;
  if (bufLen >= 15) {
    buf[12] = s.wx;
    buf[13] = s.wy;
    buf[14] = s.wz;
  }
}

// ---------------------------------------------------------------------------
// Existing core solvers (upgraded with C++20)
// ---------------------------------------------------------------------------
// bodyPart: 0=empeine (instep), 1=interior (inside), 2=pecho (chest), 3=cabeza (head)
// Optional in[14] = surfaceCode (0=dry, 1=rain, 2=snow), in[15] = bodyPartHint (-1=auto)
// Optional out[8] = bodyPart, out[9] = restitution
inline void compute_reception(const double* in, double* out, int inLen = 14, int outLen = 8) {
  const double by = in[1];
  const double bvx = in[3], bvy = in[4], bvz = in[5];
  const double spinY = in[6];
  const double pvx = in[7], pvz = in[8];
  const double controlStat = std::clamp(in[9], 20.0, 99.0);
  const double receiveAngle = in[10];
  const double diff = in[11];
  const bool firstTouchKnock = in[12] > 0.5;
  const bool enemyShot = in[13] > 0.5;
  const int surf = (inLen >= 15) ? static_cast<int>(in[14]) : 0;
  const int partHint = (inLen >= 16) ? static_cast<int>(in[15]) : -1;

  const double rvx = bvx - pvx;
  const double rvy = bvy;
  const double rvz = bvz - pvz;
  const double relSpeed = std::sqrt(rvx * rvx + rvy * rvy + rvz * rvz);

  const double cNorm = controlStat / 100.0;
  const double dirX = std::cos(receiveAngle);
  const double dirZ = std::sin(receiveAngle);

  // Body part classification & physical restitution
  int bodyPart = partHint;
  if (bodyPart < 0 || bodyPart > 3) {
    const double hSp = std::hypot(rvx, rvz);
    const double align = hSp > 0.5 ? std::abs((rvx * dirX + rvz * dirZ) / hSp) : 1.0;
    if (by >= 1.50) bodyPart = 3;                                    // cabeza
    else if (by >= 0.96) bodyPart = 2;                               // pecho
    else if (by >= 0.34 || align < 0.72 || (!firstTouchKnock && relSpeed < 13.0)) bodyPart = 1; // interior
    else bodyPart = 0;                                               // empeine
  }
  const double partRest = (bodyPart == 0) ? 0.66 : (bodyPart == 1) ? 0.40 : (bodyPart == 2) ? 0.28 : 0.62;
  const double partSteer = (bodyPart == 1) ? 0.94 : (bodyPart == 2) ? 0.80 : (bodyPart == 0) ? 0.72 : 0.76;
  const double wetPenalty = (surf == 1) ? 0.095 : (surf == 2) ? 0.115 : 0.0;

  const double baseCushion = (1.0 - partRest * 0.68) * 0.55 + cNorm * 0.46;
  const double cushion = std::clamp(baseCushion - std::max(0.0, diff) * 0.14 - (enemyShot ? 0.22 : 0.0) - wetPenalty, 0.12, 0.92);
  const double reboundCoeff = std::clamp((1.0 - cushion) * (0.72 + partRest * 0.56), 0.14, 0.96);

  double nvx, nvy, nvz, nspin, bounceDur, looseFlag, touchDist;

  if (firstTouchKnock) {
    const double knockBonus = (bodyPart == 0) ? 1.18 : (bodyPart == 1) ? 0.98 : 0.92;
    const double knockSp = std::min(10.2, (std::hypot(pvx, pvz) * 1.15 + 1.8 + cNorm * 0.9) * knockBonus);
    nvx = dirX * knockSp + rvx * reboundCoeff * 0.20;
    nvz = dirZ * knockSp + rvz * reboundCoeff * 0.20;
    nvy = by > 0.42 ? std::clamp(std::abs(bvy) * (partRest * 0.34) + 0.38, 0.0, 1.55) : 0.0;
    nspin = spinY * 0.25;
    bounceDur = std::clamp(0.14 + (1.0 - cNorm) * 0.10 + wetPenalty * 0.4, 0.11, 0.30);
    looseFlag = (surf > 0 && relSpeed > 18.0 && cNorm < 0.62) ? 1.0 : 0.0;
    touchDist = 0.58 + (bodyPart == 0 ? 0.10 : 0.0) + wetPenalty * 0.8;
  } else if (diff < 1.0) {
    const double horizRel = std::hypot(rvx, rvz);
    const double wetSlip = (surf == 1) ? 1.24 : (surf == 2) ? 1.18 : 1.0;
    const double bounceMag = horizRel * reboundCoeff * wetSlip * (0.44 + (by > 0.45 ? 0.12 : 0.0));
    const double orientSpeed = std::hypot(pvx, pvz) * (0.85 + cNorm * 0.18) + std::min(2.8, horizRel * (0.20 + partRest * 0.14) * cNorm);
    const double relNx = horizRel > 1e-4 ? (rvx / horizRel) : dirX;
    const double relNz = horizRel > 1e-4 ? (rvz / horizRel) : dirZ;
    const double blend = std::clamp((0.35 + cNorm * 0.52) * partSteer, 0.22, 0.94);
    nvx = dirX * orientSpeed + ((relNx * (1.0 - blend) + dirX * blend) * bounceMag);
    nvz = dirZ * orientSpeed + ((relNz * (1.0 - blend) + dirZ * blend) * bounceMag);

    const double impactY = std::abs(bvy);
    if (bodyPart == 2) {
      // Pecho: amortigua verticalmente y deja caer suave delante
      nvy = std::clamp(impactY * 0.18 + 0.25, 0.0, 1.05);
    } else if (bodyPart == 3) {
      // Cabeza: rebote dirigido firme
      nvy = std::clamp(impactY * 0.42 + (relSpeed * 0.12), 0.25, 2.25);
    } else if (by > 0.36 || impactY > 2.2 || (relSpeed > 9.0 && cNorm < 0.86) || surf > 0) {
      nvy = std::clamp(impactY * reboundCoeff * 0.48 + (relSpeed * reboundCoeff * 0.14), 0.22, 2.35);
    } else {
      nvy = 0.0;
    }

    nspin = spinY * (bodyPart == 2 ? 0.16 : bodyPart == 1 ? 0.22 : 0.32);
    bounceDur = std::clamp(0.06 + (relSpeed * (1.15 - cNorm)) * 0.016 + (nvy > 0.2 ? 0.07 : 0.0) + wetPenalty * 0.35, 0.06, 0.38);
    looseFlag = ((relSpeed > (surf > 0 ? 15.8 : 19.0) && cNorm < 0.72) || (bodyPart == 0 && relSpeed > 21.0 && cNorm < 0.78)) ? 1.0 : 0.0;
    touchDist = std::clamp(0.26 + bounceMag * 0.15 + (bodyPart == 0 ? 0.07 : bodyPart == 2 ? -0.04 : 0.0), 0.24, 1.12);
  } else {
    const double k = std::clamp(((diff - 1.0) * 0.46 + 0.18 + (1.0 - cNorm) * 0.14 + wetPenalty * 0.5) * (0.72 + partRest * 0.58), 0.18, 0.76);
    const double horizRel = std::hypot(rvx, rvz);
    const double rnx = horizRel > 1e-4 ? (-rvx / horizRel) : -dirX;
    const double rnz = horizRel > 1e-4 ? (-rvz / horizRel) : -dirZ;
    const double deflectSp = relSpeed * k;
    nvx = pvx * 0.42 + rnx * deflectSp;
    nvz = pvz * 0.42 + rnz * deflectSp;
    const double vyPart = (bodyPart == 2) ? 0.18 : (bodyPart == 3) ? 0.55 : (bodyPart == 0) ? 0.44 : 0.28;
    nvy = std::clamp(std::abs(bvy) * (vyPart + (1.0 - cNorm) * 0.16) + (by > 0.45 ? 0.65 : 0.15), 0.0, 3.4);
    nspin = spinY * 0.22;
    bounceDur = 0.0;
    looseFlag = 1.0;
    touchDist = 0.55;
  }

  out[0] = nvx; out[1] = nvy; out[2] = nvz; out[3] = nspin;
  out[4] = bounceDur; out[5] = looseFlag; out[6] = relSpeed; out[7] = touchDist;
  if (outLen >= 9) out[8] = static_cast<double>(bodyPart);
  if (outLen >= 10) out[9] = partRest;
}

inline int resolve_player_collisions(double* pBuf, int count, double* outPairs, int maxPairs) {
  constexpr int S = 16;
  constexpr int ITERS = 4;
  constexpr double SLOP = 0.015;
  int pairCount = 0;

  for (int i = 0; i < count; ++i) {
    double* a = pBuf + i * S;
    a[13] = 0.0; a[14] = 0.0; a[15] = 0.0;
  }

  for (int iter = 0; iter < ITERS; ++iter) {
    const double relax = (iter == 0) ? 1.0 : 0.78;
    bool anyOverlap = false;

    for (int i = 0; i < count; ++i) {
      double* a = pBuf + i * S;
      const double yA = a[1], rA = a[5], hA = a[6], mA = std::max(45.0, a[7]);
      const bool fixA = a[9] > 0.5;

      for (int j = i + 1; j < count; ++j) {
        double* b = pBuf + j * S;
        const double yB = b[1], rB = b[5], hB = b[6], mB = std::max(45.0, b[7]);
        const bool fixB = b[9] > 0.5;

        if (yA > yB + hB || yB > yA + hA) continue;
        const double dx = b[0] - a[0], dz = b[2] - a[2];
        const double rSum = rA + rB;
        const double d2 = dx * dx + dz * dz;
        if (d2 >= rSum * rSum) continue;

        double nx = 0.0, nz = 0.0, d = 0.0;
        if (d2 < 1e-8) {
          // Deterministic golden-angle fallback so exact overlaps never stick permanently
          const double ang = static_cast<double>(i) * 2.3999632 + static_cast<double>(j) * 1.1;
          nx = std::cos(ang);
          nz = std::sin(ang);
          d = 0.0;
        } else {
          d = std::sqrt(d2);
          nx = dx / d;
          nz = dz / d;
        }

        const double pen = rSum - d;
        if (pen <= SLOP && iter > 0) continue;
        anyOverlap = true;

        const double invA = fixA ? 0.0 : (1.0 / mA);
        const double invB = fixB ? 0.0 : (1.0 / mB);
        const double invSum = invA + invB;
        if (invSum <= 0.0) continue;

        const double sepBiasA = invA / invSum;
        const double sepBiasB = invB / invSum;
        const double corr = (iter == 0 ? pen : std::max(0.0, pen - SLOP)) * relax;
        a[0] -= nx * corr * sepBiasA;
        a[2] -= nz * corr * sepBiasA;
        b[0] += nx * corr * sepBiasB;
        b[2] += nz * corr * sepBiasB;

        // Impulse, friction, imbalance & event logging run once on pass 0 to avoid multi-body jitter
        if (iter > 0) continue;

        const double rvx = b[3] - a[3];
        const double rvz = b[4] - a[4];
        const double vn = rvx * nx + rvz * nz;
        const bool rivals = static_cast<int>(a[10]) != static_cast<int>(b[10]);

        // Shoulder-to-shoulder active push even when bodies press side-by-side (small vn)
        if (rivals && !fixA && !fixB && pen > 0.08 && vn > -0.85) {
          const double strA0 = std::max(30.0, a[8]) * (a[12] > 0.5 ? 1.32 : 1.0) * (mA / 78.0);
          const double strB0 = std::max(30.0, b[8]) * (b[12] > 0.5 ? 1.32 : 1.0) * (mB / 78.0);
          const double pushA = std::clamp(strB0 / (strA0 + strB0), 0.18, 0.82);
          const double pushB = 1.0 - pushA;
          const double shove = std::min(1.4, pen * 3.8);
          a[14] -= nx * shove * pushA;
          a[15] -= nz * shove * pushA;
          b[14] += nx * shove * pushB;
          b[15] += nz * shove * pushB;
          a[13] = std::max(a[13], std::clamp(pen * 0.24 * pushA, 0.0, 0.16));
          b[13] = std::max(b[13], std::clamp(pen * 0.24 * pushB, 0.0, 0.16));
        }

        if (vn < 0.0) {
          // Persistent low-speed contacts (crowded corners/free kicks) use zero restitution to kill jitter
          const double rest = (-vn < 0.9) ? 0.0 : (rivals ? 0.36 : 0.16);
          const double jNorm = std::min(18.0, -(1.0 + rest) * vn / invSum);

          a[3] -= jNorm * invA * nx; a[4] -= jNorm * invA * nz;
          b[3] += jNorm * invB * nx; b[4] += jNorm * invB * nz;

          const double tx = -nz, tz = nx;
          const double vt = rvx * tx + rvz * tz;
          const double mu = rivals ? 0.22 : 0.13;
          const double maxTan = jNorm * mu;
          const double jTan = std::clamp(-vt / invSum, -maxTan, maxTan);

          a[3] -= jTan * invA * tx; a[4] -= jTan * invA * tz;
          b[3] += jTan * invB * tx; b[4] += jTan * invB * tz;

          if (rivals && -vn > 1.35 && std::abs(vt) < 1.5) {
            const double glanceSign = (vt >= 0.0 ? 1.0 : -1.0);
            const double glance = std::min(1.45, (-vn - 1.0) * 0.30) * glanceSign;
            a[3] -= tx * glance * sepBiasA; a[4] -= tz * glance * sepBiasA;
            b[3] += tx * glance * sepBiasB; b[4] += tz * glance * sepBiasB;
          }

          if (rivals && !fixA && !fixB && -vn > 0.85) {
            const double momA = std::max(0.0, a[3] * nx + a[4] * nz) * mA;
            const double momB = std::max(0.0, -(b[3] * nx + b[4] * nz)) * mB;
            const double strA = std::max(30.0, a[8]) * (a[12] > 0.5 ? 1.32 : 1.0) * (mA / 78.0) + momA * 0.075;
            const double strB = std::max(30.0, b[8]) * (b[12] > 0.5 ? 1.32 : 1.0) * (mB / 78.0) + momB * 0.075;
            const double impact = -vn;

            const double ratioA = std::clamp(strB / (strA + strB), 0.14, 0.86);
            const double ratioB = 1.0 - ratioA;
            const double imbScale = 0.11 + std::min(0.08, impact * 0.012);
            const double imbA = std::clamp((impact - 0.8) * imbScale * ratioA, 0.0, 0.58);
            const double imbB = std::clamp((impact - 0.8) * imbScale * ratioB, 0.0, 0.58);

            if (imbA > 0.04) {
              a[13] = std::max(a[13], imbA);
              a[14] -= nx * impact * ratioA * 0.68;
              a[15] -= nz * impact * ratioA * 0.68;
            }
            if (imbB > 0.04) {
              b[13] = std::max(b[13], imbB);
              b[14] += nx * impact * ratioB * 0.68;
              b[15] += nz * impact * ratioB * 0.68;
            }

            double spillFlag = 0.0;
            if (a[11] > 0.5 && imbA > 0.24 && ratioA > 0.51 && impact > 3.2) spillFlag = 1.0;
            else if (b[11] > 0.5 && imbB > 0.24 && ratioB > 0.51 && impact > 3.2) spillFlag = 2.0;

            if (pairCount < maxPairs && impact > 1.75) {
              double* op = outPairs + pairCount * 4;
              op[0] = static_cast<double>(i);
              op[1] = static_cast<double>(j);
              op[2] = impact;
              op[3] = spillFlag;
              ++pairCount;
            }
          }
        }
      }
    }

    if (!anyOverlap) break;
  }
  return pairCount;
}

inline void flight_sim(double speed, double angle, double spinY, double lift, double h0, double hEnd,
                       double* outRange, double* outLat, double* outTime) {
  BallState s;
  s.x = 0.0; s.y = h0; s.z = 0.0;
  s.vx = speed * std::cos(angle);
  s.vy = speed * std::sin(angle);
  s.vz = 0.0;
  s.spinY = spinY;
  s.lift = lift;
  sync_spin_3d(s);
  const double dt = 1.0 / 90.0;
  double t = 0.0;
  for (int i = 0; i < 700; ++i) {
    const double py = s.y;
    step_ball(s, dt, 0);
    t += dt;
    if ((s.vy <= 0.0 && s.y <= hEnd && py >= s.y) || s.y <= BallConstants::R + 1e-3) break;
  }
  *outRange = s.x;
  *outLat = s.z;
  *outTime = t;
}

inline void aim_velocity(double fx, double fz, double tx, double tz, double angle,
                         double spinY, double lift, double h0, double hEnd, double* out) {
  const double d = std::hypot(tx - fx, tz - fz);
  double lo = 3.0, hi = 46.0;
  double range = 0.0, lat = 0.0, time = 0.0;
  for (int i = 0; i < 18; ++i) {
    const double v = 0.5 * (lo + hi);
    flight_sim(v, angle, spinY, lift, h0, hEnd, &range, &lat, &time);
    if (std::hypot(range, lat) < d) lo = v;
    else hi = v;
  }
  const double speed = 0.5 * (lo + hi);
  flight_sim(speed, angle, spinY, lift, h0, hEnd, &range, &lat, &time);
  const double yaw = std::atan2(tz - fz, tx - fx) - std::atan2(lat, range);
  const double ch = std::cos(angle) * speed;
  out[0] = std::cos(yaw) * ch;
  out[1] = std::sin(angle) * speed;
  out[2] = std::sin(yaw) * ch;
  out[3] = speed;
  out[4] = time;
  out[5] = yaw;
}

inline void height_at(double speed, double elev, double spinY, double h0, double D, double lift,
                      double* outY, double* outLat, double* outTime, bool* outReached) {
  BallState s;
  s.x = 0.0; s.y = h0; s.z = 0.0;
  s.vx = speed * std::cos(elev);
  s.vy = speed * std::sin(elev);
  s.vz = 0.0;
  s.spinY = spinY;
  s.lift = lift;
  sync_spin_3d(s);
  if (s.y <= BallConstants::R && s.vy <= 0.0) { s.y = BallConstants::R; s.vy = 0.0; }
  const double dt = 1.0 / 90.0;
  double t = 0.0;
  for (int i = 0; i < 400; ++i) {
    step_ball(s, dt, 0);
    t += dt;
    if (s.x >= D) {
      *outY = s.y; *outLat = s.z; *outTime = t; *outReached = true;
      return;
    }
    if (std::abs(s.vx) < 0.3) break;
  }
  *outY = s.y; *outLat = s.z; *outTime = t; *outReached = false;
}

inline void solve_shot(double D, double speed, double targetY, double spinY, double h0, double lift, double* out) {
  double lo = -0.12, hi = 0.78;
  double ry = 0.0, rlat = 0.0, rtime = 0.0;
  bool reached = false;
  for (int i = 0; i < 16; ++i) {
    const double e = 0.5 * (lo + hi);
    height_at(speed, e, spinY, h0, D, lift, &ry, &rlat, &rtime, &reached);
    if (!reached || ry < targetY) lo = e;
    else hi = e;
  }
  const double elev = 0.5 * (lo + hi);
  height_at(speed, elev, spinY, h0, D, lift, &ry, &rlat, &rtime, &reached);
  out[0] = elev;
  out[1] = -std::atan2(rlat, D);
  out[2] = rtime;
}

inline bool predict_goal_cross(const double* bIn, double gx, double maxT, double* out) {
  BallState s;
  s.x = bIn[0]; s.y = bIn[1]; s.z = bIn[2];
  s.vx = bIn[3]; s.vy = bIn[4]; s.vz = bIn[5];
  s.spinY = bIn[6]; s.lift = bIn[7];
  sync_spin_3d(s);
  const double sg = gx > 0.0 ? 1.0 : -1.0;
  if (sg * s.vx <= 0.5) return false;
  const double dt = 1.0 / 120.0;
  for (double t = 0.0; t < maxT; t += dt) {
    const double px = s.x, py = s.y, pz = s.z;
    step_ball(s, dt, 0);
    if (sg * (s.x - gx) >= 0.0) {
      const double dx = s.x - px;
      const double k = (gx - px) / (std::abs(dx) > 1e-9 ? dx : 1e-9);
      out[0] = pz + (s.z - pz) * k;
      out[1] = py + (s.y - py) * k;
      out[2] = t + dt * k;
      return true;
    }
    if (std::hypot(s.vx, s.vz) < 0.2) return false;
  }
  return false;
}

inline void predict_trajectory(const double* bIn, int nPts, double predDt, int sub,
                               float* outX, float* outY, float* outZ, int surface = 0) {
  BallState s;
  s.x = bIn[0]; s.y = bIn[1]; s.z = bIn[2];
  s.vx = bIn[3]; s.vy = bIn[4]; s.vz = bIn[5];
  s.spinY = bIn[6]; s.lift = bIn[7];
  sync_spin_3d(s);
  const double h = predDt / std::max(1, sub);
  for (int i = 0; i < nPts; ++i) {
    outX[i] = static_cast<float>(s.x);
    outY[i] = static_cast<float>(s.y);
    outZ[i] = static_cast<float>(s.z);
    for (int k = 0; k < sub; ++k) step_ball(s, h, surface);
  }
}

// ---------------------------------------------------------------------------
// NEW C++20 GAMEPLAY & TACTICAL INTELLIGENCE SYSTEMS (#3 .. #20)
// ---------------------------------------------------------------------------

// 3. Expected Threat (xT) continuous spatial bilinear field
[[nodiscard]] inline double eval_pitch_xt(double u, double v) noexcept {
  const double nx = clamp_val((u + PitchConstants::HL) / (2.0 * PitchConstants::HL), 0.0, 0.9999) * 11.0;
  const double nz = clamp_val((v + PitchConstants::HW) / (2.0 * PitchConstants::HW), 0.0, 0.9999) * 7.0;
  const int ix = static_cast<int>(nx);
  const int iz = static_cast<int>(nz);
  const double fx = nx - ix;
  const double fz = nz - iz;
  const double v00 = XT_GRID[ix][iz];
  const double v10 = XT_GRID[ix + 1][iz];
  const double v01 = XT_GRID[ix][iz + 1];
  const double v11 = XT_GRID[ix + 1][iz + 1];
  return std::lerp(std::lerp(v00, v10, fx), std::lerp(v01, v11, fx), fz);
}

// 4. Shot xG & Blocker Cone Spatial Evaluator
// oppBuf stride 3: [x, z, isGK]
// out: [xg, dist, openAngle, blockers]
inline void eval_shot_xg_pro(double sx, double sz, double shotStat, int dir,
                             const double* oppBuf, int oppCount, double* out) noexcept {
  const double gx = PitchConstants::HL * dir;
  const double dx = std::abs(gx - sx);
  const double d = std::hypot(gx - sx, sz);
  const double open = std::abs(std::atan2(PitchConstants::GOAL_HW - sz, dx) - std::atan2(-PitchConstants::GOAL_HW - sz, dx));
  int blockers = 0;
  double gkCoverage = 1.0;

  const double segX = gx - sx;
  const double segZ = -sz;
  const double len2 = segX * segX + segZ * segZ;

  for (int i = 0; i < oppCount; ++i) {
    const double ox = oppBuf[i * 3];
    const double oz = oppBuf[i * 3 + 1];
    const bool isGK = oppBuf[i * 3 + 2] > 0.5;
    double t = 0.0;
    if (len2 > 1e-6) {
      t = ((ox - sx) * segX + (oz - sz) * segZ) / len2;
    }
    const double tClamped = std::clamp(t, 0.0, 1.0);
    const double px = sx + segX * tClamped;
    const double pz = sz + segZ * tClamped;
    const double distSeg = std::hypot(ox - px, oz - pz);

    if (isGK) {
      if (tClamped > 0.15 && distSeg < 2.2) {
        gkCoverage = std::clamp(0.68 + distSeg * 0.14, 0.66, 1.0);
      }
    } else {
      if (distSeg < 1.0 && t > 0.03 && t < 0.95) {
        blockers++;
      }
    }
  }

  double xg = std::clamp(open / 1.1, 0.0, 1.0) * std::exp(-d / 17.0) * 1.62;
  xg *= std::pow(0.55, blockers) * gkCoverage * (0.70 + shotStat / 330.0);
  out[0] = std::clamp(xg, 0.0, 0.95);
  out[1] = d;
  out[2] = open;
  out[3] = static_cast<double>(blockers);
}

// 5. Passing Lane Interception & Risk Tensor
// oppBuf stride 4: [x, z, topSpeed, unavailableFlag]
// out: [risk (0..1), minMarginSec, interceptBiasDir]
inline void eval_pass_lane_tensor(double ax, double az, double bx, double bz, double ballSpeed,
                                  const double* oppBuf, int oppCount, double* out) noexcept {
  double risk = 0.0;
  double minMargin = 9.0;
  double biasDir = 0.0;

  const double segX = bx - ax;
  const double segZ = bz - az;
  const double len = std::hypot(segX, segZ);
  const double len2 = len * len;
  const double safeSp = std::max(4.0, ballSpeed);

  for (int i = 0; i < oppCount; ++i) {
    if (oppBuf[i * 4 + 3] > 0.5) continue;
    const double ox = oppBuf[i * 4];
    const double oz = oppBuf[i * 4 + 1];
    const double topSp = std::max(4.0, oppBuf[i * 4 + 2]);

    double t = 0.0;
    if (len2 > 1e-6) {
      t = std::clamp(((ox - ax) * segX + (oz - az) * segZ) / len2, 0.0, 1.0);
    }
    const double px = ax + segX * t;
    const double pz = az + segZ * t;
    const double dPerp = std::hypot(ox - px, oz - pz);
    const double along = t * len;
    if (along < 1.2 && dPerp > 1.2) continue;

    const double tb = along / safeSp;
    const double to = std::max(0.0, dPerp - 0.9) / (topSp * 0.85) + 0.18;
    const double margin = to - tb;
    if (margin < minMargin) {
      minMargin = margin;
      const double cross = segX * (oz - az) - segZ * (ox - ax);
      biasDir = cross >= 0.0 ? -1.0 : 1.0;
    }
    const double k = (margin < 0.0) ? 1.0 : (margin < 0.35 ? 1.0 - margin / 0.35 : 0.0);
    if (k > risk) risk = k;
  }

  out[0] = risk;
  out[1] = minMargin;
  out[2] = biasDir;
}

// 6. Through-Ball Timing & GK Sweep Intercept Race Solver
// oppBuf stride 4: [x, z, topSpeed, isGK]
// out: [targetX, targetZ, mateTime, adv, passDist]
[[nodiscard]] inline bool solve_through_ball_pro(double px, double pz, double tx, double tz,
                                                 double tvx, double tvz, double tTopSp,
                                                 int dir, double power,
                                                 const double* oppBuf, int oppCount, double* out) noexcept {
  const double sp = std::hypot(tvx, tvz);
  double rx = static_cast<double>(dir), rz = 0.0;
  if (sp > 1.4) {
    rx = (tvx / sp) * 0.72 + dir * 0.28;
    rz = (tvz / sp) * 0.72;
    const double l = std::hypot(rx, rz);
    if (l > 1e-6) { rx /= l; rz /= l; }
  }
  const double lead = 3.8 + power * 10.5 + sp * 0.85;
  double x = tx + rx * lead;
  double z = clamp_val(tz + rz * lead, -PitchConstants::HW + 2.2, PitchConstants::HW - 2.2);
  x = (dir > 0) ? std::min(x, PitchConstants::HL - 3.5) : std::max(x, -PitchConstants::HL + 3.5);

  const double D = std::hypot(x - px, z - pz);
  if (D < 5.5 || D > 52.0) return false;
  if ((x - px) * dir < -4.0) return false;

  const double tm = std::hypot(x - tx, z - tz) / (std::max(4.5, tTopSp) * 0.92) + 0.18;
  double td = 9.0;
  for (int i = 0; i < oppCount; ++i) {
    const double ox = oppBuf[i * 4];
    const double oz = oppBuf[i * 4 + 1];
    const double oSp = std::max(4.5, oppBuf[i * 4 + 2]);
    const bool isGK = oppBuf[i * 4 + 3] > 0.5;
    const double k = std::hypot(x - ox, z - oz) / (oSp * 0.90) + (isGK ? 0.28 : 0.0);
    if (k < td) td = k;
  }

  out[0] = x; out[1] = z; out[2] = tm; out[3] = td - tm; out[4] = D;
  return true;
}

// 7. Half-Space Penetration & Off-Ball Support Run Optimizer
// oppBuf stride 2: [x, z]
// out: [bestX, bestZ, bestScore]
[[nodiscard]] inline bool score_support_runs(double px, double pz, double pAu, double pAv,
                                               double cx, double cz, double offsideU, int dir, double tempo,
                                               const double* oppBuf, int oppCount, double* out) noexcept {
  constexpr std::array<double, 7> ANGS = {-2.2, -1.4, -0.7, 0.7, 1.4, 2.2, std::numbers::pi_v<double>};
  const double a0 = dir > 0 ? 0.0 : std::numbers::pi_v<double>;
  const double cu = cx * dir;
  const double baseXt = eval_pitch_xt(cu, cz * dir);

  double bestScore = -1e9;
  double bestX = cx, bestZ = cz;
  bool found = false;

  for (double angOff : ANGS) {
    for (double r = 7.5; r <= 15.5; r += 4.0) {
      const double x = cx + std::cos(a0 + angOff) * r;
      const double z = cz + std::sin(a0 + angOff) * r;
      if (std::abs(x) > PitchConstants::HL - 2.0 || std::abs(z) > PitchConstants::HW - 2.0) continue;
      const double u = x * dir;
      const double v = z * dir;
      if (u > offsideU - 0.5 && u > cu) continue;

      // Pass lane openness + nearest defender + xT half-space value
      double laneMin = 9.0;
      double nearOpp = 12.0;
      const double segX = x - cx, segZ = z - cz;
      const double len2 = segX * segX + segZ * segZ;
      for (int k = 0; k < oppCount; ++k) {
        const double ox = oppBuf[k * 2];
        const double oz = oppBuf[k * 2 + 1];
        const double dPoint = std::hypot(ox - x, oz - z);
        if (dPoint < nearOpp) nearOpp = dPoint;
        if (len2 > 1e-6) {
          const double t = ((ox - cx) * segX + (oz - cz) * segZ) / len2;
          if (t > 0.05 && t < 0.97) {
            const double dSeg = std::hypot(ox - (cx + segX * t), oz - (cz + segZ * t));
            if (dSeg < laneMin) laneMin = dSeg;
          }
        }
      }
      const double openLane = clamp_val(laneMin / 4.0, 0.0, 1.0);
      const double openSpot = std::min(nearOpp, 8.0) / 8.0;
      const double xtGain = (eval_pitch_xt(u, v) - baseXt) * 1.4;
      const double s = openLane * 1.05 + openSpot * 0.58 + xtGain -
                       std::hypot(u - pAu, v - pAv) / 25.0 -
                       std::hypot(x - px, z - pz) / 40.0 +
                       ((u - cu) / 14.0) * 0.24 * tempo;
      if (s > bestScore) {
        bestScore = s;
        bestX = x;
        bestZ = z;
        found = true;
      }
    }
  }
  out[0] = bestX; out[1] = bestZ; out[2] = bestScore;
  return found;
}

// 8. Free-Kick Curl vs Jumping Defensive Wall Trajectory Solver
// out: [strategyCode (0=overWallCurl, 1=powerDip, 2=underWall), spin, lift, aimY, aimZBias]
inline void solve_free_kick_wall(double bx, double bz, double targetZ, int dir, double shotStat,
                                 double wallX, double wallZ, double* out) noexcept {
  const double gx = PitchConstants::HL * dir;
  const double distGoal = std::hypot(gx - bx, targetZ - bz);
  const double distWall = std::hypot(wallX - bx, wallZ - bz);
  const double tech = 0.76 + (clamp_val(shotStat, 40.0, 99.0) / 100.0) * 0.36;

  // Jumping wall effective clearance height ~2.32 m at ~9.15 m distance
  double strat = 0.0; // overWallCurl default
  double spin = -((targetZ >= 0.0) ? 1.0 : -1.0) * dir * 1.05 * tech;
  double lift = -0.26;
  double aimY = 1.65;
  double aimZBias = 0.0;

  if (distGoal > 25.5) {
    // Long-range knuckle dip over/past wall
    strat = 1.0;
    spin *= 0.25;
    lift = -0.34;
    aimY = 1.92;
  } else if (distGoal < 20.5 && distWall > 7.5 && std::abs(bz) < 7.0) {
    // Option to drill under jumping wall if close
    strat = 2.0;
    spin *= 0.25;
    lift = -0.06;
    aimY = 0.22;
  } else {
    // Classic curled over-wall strike around the far corner
    aimZBias = (bz >= 0.0 ? -0.35 : 0.35);
    aimY = clamp_val(1.48 + (25.0 - distGoal) * 0.05, 1.35, 2.05);
  }
  out[0] = strat; out[1] = spin; out[2] = lift; out[3] = aimY; out[4] = aimZBias;
}

// 9. Goalkeeper Angle Bisector, Sweeper-Keeper & Positioning Solver
// out: [tx, tz, sprintFlag, rushMode]
inline void solve_gk_position_pro(double bx, double bz, double gx, int dir,
                                  double tacLine, bool weHavePoss,
                                  double nearestDefDist, bool carrierIsOpp,
                                  double* out) noexcept {
  const double dBG = std::max(1.0, std::hypot(bx - gx, bz));
  const double central = std::abs(bx - gx) / dBG;
  // Tight angle pulls GK closer to near-post bisector
  double r = std::max(0.9, clamp_val(dBG * 0.13, 1.0, 7.0) * (0.3 + 0.7 * central));
  const double ballU = bx * dir;
  if (ballU > 0.0 && weHavePoss) {
    r = clamp_val(8.0 + tacLine * 8.0, 7.0, 16.0);
  }
  double tx = gx + ((bx - gx) / dBG) * r;
  double tz = (bz / dBG) * r;
  double sprint = 0.0;
  double rush = 0.0;

  if (carrierIsOpp) {
    const double cu = bx * dir;
    const bool inDangerZone = cu < -PitchConstants::HL + 24.0 && std::abs(bz) < 16.0;
    if (inDangerZone && (nearestDefDist > 5.8 || (cu < -PitchConstants::HL + PitchConstants::BOX_D && nearestDefDist > 2.2))) {
      r = clamp_val(dBG - 3.4, 1.0, 7.5);
      tx = gx + ((bx - gx) / dBG) * r;
      tz = (bz / dBG) * r;
      sprint = 1.0;
      rush = 1.0;
    }
  }
  out[0] = tx; out[1] = tz; out[2] = sprint; out[3] = rush;
}

// 10. Goalkeeper Shot-Read, Reaction Delay & Safe Wide Parry Vector
// out: [reactionSec, catchFlag, parryVx, parryVy, parryVz, diveType]
inline void solve_gk_save_pro(double gkPosZ, double gkRating, double gkReachMul, double baseReact,
                              double ballX, double ballY, double ballZ, double ballVx, double ballVy, double ballVz,
                              int dir, double hitZ, double hitY, double* out) noexcept {
  const double bSpeed = std::sqrt(ballVx * ballVx + ballVy * ballVy + ballVz * ballVz);
  const double gx = -PitchConstants::HL * dir;
  const double dx = ballX - gx;
  const double dist = std::hypot(dx, ballZ - gkPosZ);
  const double shotAng = std::atan2(std::abs(ballZ - hitZ), std::max(1.0, std::abs(dx)));
  const double gNorm = clamp_val(gkRating / 100.0, 0.45, 0.99);
  // Nonlinear stat-dependent reaction delay adjusted by distance & shot angle
  const double reactDiff = std::pow(1.0 - gNorm, 1.35) * 0.38;
  const double angDelay = std::min(0.06, shotAng * 0.055);
  const double distAdj = (dist < 10.5) ? -0.045 : std::min(0.05, (dist - 18.0) * 0.0025);
  const double reactionSec = clamp_val(baseReact + reactDiff + angDelay + distAdj, 0.055, 0.48);

  const double lat = std::abs(hitZ - gkPosZ);
  const double armReach = 1.95 * gkReachMul * (0.9 + gNorm * 0.14);
  const bool fastShot = bSpeed > 21.5;
  const bool cornerStretch = lat > armReach * 0.68 || hitY > 1.72;
  const bool shouldCatch = !fastShot && !cornerStretch && (gNorm * gkReachMul > 0.56);

  // Safe wide parry directs rebound toward flanks/touchlines rather than penalty spot
  const double side = (std::abs(hitZ) > 0.35) ? (hitZ >= 0.0 ? 1.0 : -1.0) : (ballVz >= 0.0 ? 1.0 : -1.0);
  const double parryAng = std::atan2(side * 0.85, static_cast<double>(dir) * 0.52);
  const double parrySp = clamp_val(bSpeed * 0.44 + 3.5, 6.5, 14.5);

  double diveType = 0.0; // 0=catch/smother, 1=lowReach, 2=midDive, 3=topCornerFly
  if (lat < 0.75 && hitY < 1.15) diveType = 0.0;
  else if (hitY < 0.9) diveType = 1.0;
  else if (hitY < 1.75) diveType = 2.0;
  else diveType = 3.0;

  out[0] = reactionSec;
  out[1] = shouldCatch ? 1.0 : 0.0;
  out[2] = std::cos(parryAng) * parrySp;
  out[3] = clamp_val(1.4 + hitY * 0.65, 1.0, 4.2);
  out[4] = std::sin(parryAng) * parrySp;
  out[5] = diveType;
}

// 11. Tackle Reach, Clean-Win, Foul & Card Severity Solver
// Calibrated on real match tackle/card profiles (standing vs sliding, wet/snow slip)
// out: [reach, winProb, foulProb, cardSeverity (0=none, 1=foulOnly, 2=yellow, 3=red)]
inline void solve_tackle_duel_pro(double defRating, double defStr, double attDrib, double attStr, double attCtrl,
                                  double approachCos, bool slide, bool shotBlock, bool hook,
                                  bool behind, bool ballFirst, double ballGap, double relSpeed,
                                  bool attShield, bool attFeint, bool attSprint, double attSpeed,
                                  double tackleQuality, double tackleSkill, double* out,
                                  int surfaceCode = 0) noexcept {
  const bool wet = surfaceCode == 1;
  const bool snow = surfaceCode == 2;
  const double surfReach = slide ? (wet ? 1.14 : snow ? 1.05 : 1.0) : (wet ? 1.03 : 1.0);
  const double reach = (slide ? 1.56 : 1.12) * surfReach *
                       (shotBlock ? 1.22 : (hook ? 1.08 : 1.0)) *
                       (approachCos < 0.25 ? 0.74 : (approachCos > 0.78 ? 1.06 : 0.92));

  // Standing tackles are more controlled & reliable frontally; sliding extends reach but loses accuracy when late/wet.
  double prob = (slide ? 0.50 : 0.59) + (defRating - attDrib) * 0.0062 + (defStr - attStr) * 0.0022;
  prob += (ballFirst ? (slide ? 0.20 : 0.16) : (slide ? -0.18 : -0.12)) + approachCos * 0.08 + (hook ? 0.08 : 0.0) + (shotBlock ? 0.14 : 0.0);
  prob *= tackleQuality;
  if (behind) prob -= slide ? 0.28 : 0.20;
  if (attShield) prob -= 0.16 + (attStr - defStr) * 0.004;
  if (attFeint) prob -= slide ? 0.32 : 0.25;
  if (attSprint && attSpeed > 5.2) prob += 0.11 + std::min(0.08, (attSpeed - 5.2) * 0.02);
  if (attSpeed > 7.2 && attCtrl < 70.0) prob += 0.05;
  if (wet) prob -= slide ? 0.065 : 0.03;
  else if (snow) prob -= slide ? 0.085 : 0.05;
  prob = clamp_val(prob * tackleSkill, 0.07, 0.92);

  const bool late = !ballFirst || ballGap > 0.40;
  // Foul & card risk calibrated against clean-ball contact and tackle type
  const double baseFoul = slide ? 0.18 : 0.065;
  const double latePen = late ? (slide ? 0.26 : 0.14) : -0.035;
  const double behindPen = behind ? (slide ? 0.34 : 0.24) : 0.0;
  const double slipFoul = wet ? (slide ? 0.11 : 0.045) : snow ? (slide ? 0.08 : 0.04) : 0.0;
  double foulP = (baseFoul + behindPen + latePen + slipFoul +
                  std::max(0.0, relSpeed - 2.8) * (slide ? 0.032 : 0.022) -
                  (defRating - 70.0) * 0.0032 - (hook ? 0.04 : 0.0)) *
                 (shotBlock ? 0.32 : 1.0);
  foulP = clamp_val(foulP, 0.02, 0.86);

  double severity = 1.0;
  const bool recklessSlide = slide && ((behind && relSpeed > 4.2) || (late && behind && relSpeed > 3.2) || (wet && late && relSpeed > 5.6));
  const bool dogsoBehind = behind && relSpeed > 6.2 && late;
  if (recklessSlide || dogsoBehind) severity = 3.0;
  else if ((slide && (late || behind || wet || relSpeed > 3.4)) || (behind && late) || (late && relSpeed > 4.4)) severity = 2.0;

  out[0] = reach; out[1] = prob; out[2] = foulP; out[3] = severity;
}

// 12. Shielding & Shoulder-Charge Leverage Torque
// out: [impAx, impAz, balDrainA, balDrainB, spillCarrier]
inline void solve_shoulder_duel(double nx, double nz, double avx, double avz, double bvx, double bvz,
                                double massA, double massB, double strA, double strB,
                                bool shieldA, bool shieldB, bool aHasBall, double* out) noexcept {
  const double rel = (bvx - avx) * nx + (bvz - avz) * nz;
  const double impact = std::max(0.0, -rel);
  const double momA = std::max(0.0, avx * nx + avz * nz) * massA;
  const double momB = std::max(0.0, -(bvx * nx + bvz * nz)) * massB;
  const double effA = std::max(30.0, strA) * (shieldA ? 1.26 : 1.0) * (massA / 78.0) + momA * 0.065;
  const double effB = std::max(30.0, strB) * (shieldB ? 1.26 : 1.0) * (massB / 78.0) + momB * 0.065;
  const double ratioA = clamp_val(effB / (effA + effB), 0.16, 0.84);
  const double ratioB = 1.0 - ratioA;

  const double drainA = clamp_val((impact - 1.0) * 0.105 * ratioA, 0.0, 0.48);
  const double drainB = clamp_val((impact - 1.0) * 0.105 * ratioB, 0.0, 0.48);

  out[0] = -nx * impact * ratioA * 0.52;
  out[1] = -nz * impact * ratioA * 0.52;
  out[2] = drainA;
  out[3] = drainB;
  out[4] = (aHasBall && drainA > 0.27 && ratioA > 0.53 && impact > 3.9) ? 1.0 : 0.0;
}

// 13. Aerial Header Duel & Jump Apex Timing Solver
// out: [duelScore, timingQuality]
inline void solve_aerial_duel_pro(double physStat, double strStat, double heightMul, double jumpH,
                                  bool jumping, double jumpProg, double dist, double ballY,
                                  double alignDot, bool manualJump, double* out) noexcept {
  const double headBase = 1.78 * heightMul;
  const double jumpBonus = jumping
    ? (18.0 + jumpH * 15.0 - std::abs(jumpProg - 0.5) * 8.0)
    : std::max(0.0, 4.0 - std::abs(ballY - headBase) * 6.0);
  const double facing = std::max(0.0, alignDot) * 0.25;
  const double heightBonus = (heightMul - 1.0) * 45.0;
  const double score = (physStat + strStat) * 0.5 + jumpBonus + facing + heightBonus + (manualJump ? 5.0 : 0.0) - dist * 26.0;
  const double timing = jumping
    ? clamp_val(1.06 - std::abs(jumpProg - 0.5) * 0.90 - std::abs(ballY - (headBase + jumpH)) * 0.45, 0.55, 1.06)
    : 0.78;
  out[0] = score;
  out[1] = timing;
}

// 14. First-Touch Cushion & Wet-Turf Slip Physics
// out: [difficulty, settleFactor, wetSlip]
inline void solve_first_touch_pro(double relSpeed, double controlStat, double press, double ballY,
                                  double playerSp, double fatigue, double balance, double turfMoisture,
                                  bool passTarget, bool sameTeamPass, bool sprinting, bool shielding, bool enemyShot,
                                  double* out) noexcept {
  const double wetSlip = turfMoisture * std::max(0.0, relSpeed - 9.5) * 0.018;
  double diff = relSpeed / (10.0 + controlStat * 0.22) + press * 0.12 + (ballY > 0.6 ? 0.20 : 0.0) +
                (playerSp > 6.5 ? 0.10 : 0.0) + fatigue * 0.08 + wetSlip + (1.0 - clamp_val(balance, 0.25, 1.0)) * 0.28;
  if (passTarget) diff -= 0.28;
  else if (sameTeamPass) diff -= 0.12;
  if (sprinting) diff += 0.06;
  if (shielding) diff -= 0.08;
  if (enemyShot) diff += 0.50;
  const double settle = clamp_val(0.24 + controlStat * 0.004 - diff * 0.08, 0.24, 0.64);
  out[0] = diff;
  out[1] = settle;
  out[2] = wetSlip;
}

// 15. Dynamic Pressing Trap & Compactness Line Shifter
// out: [lineReact, trapTriggerScore, recommendedPressers]
inline void eval_pressing_trap(double carrierPresDist, double carrierFacingAtkDot, double carrierSpeed,
                               double ballU, double tacLine, double tacPressing, double profPressers,
                               bool counterpress, bool teamPressActive, double* out) noexcept {
  double lineReact = 0.0;
  if (carrierPresDist < 2.6 || carrierFacingAtkDot < 0.32) {
    lineReact = 3.2; // Squeeze upward when carrier is pressed or facing backwards
  } else if (carrierPresDist > 4.2 && carrierFacingAtkDot > 0.32) {
    lineReact = -3.6; // Drop off to protect space behind high line
  }
  const double trapZone = (ballU > -18.0 && ballU < 12.0 && carrierSpeed < 3.6) ? 1.0 : 0.0;
  const double trapScore = clamp_val(trapZone * tacLine * tacPressing * (carrierFacingAtkDot < 0.2 ? 1.35 : 0.9), 0.0, 1.2);

  int n = static_cast<int>(clamp_val(std::round(profPressers * (0.55 + tacPressing * 0.75)), 1.0, 3.0));
  if (counterpress) n = std::max(n, 2);
  if (teamPressActive) n = std::max(n, 3);
  if (ballU < -25.0) n = std::max(n, 2);

  out[0] = lineReact;
  out[1] = trapScore;
  out[2] = static_cast<double>(n);
}

// 16. Sprint Turn-Radius, Traction & Inertia Limiter
// out: [grip, targetSpeedScale, cutDampFactor, balanceDrain, turnRateMul]
inline void solve_locomotion_traction(double x, double z, double turfGrip, double vx, double vz,
                                      double mx, double mz, double agilityRegate, double ctrlStat,
                                      bool hasBall, bool feinting, double dt, double* out) noexcept {
  const double wear = turf_wear_at(x, z);
  const double grip = clamp_val(turfGrip * (1.0 - wear * 0.14), 0.64, 1.08);
  const double curSp = std::hypot(vx, vz);
  const double align = (curSp > 0.15) ? (vx * mx + vz * mz) / curSp : 1.0;
  const double alignW = clamp_val((align + 0.35) / 1.05, 0.0, 1.0);
  const double alignCurve = alignW * alignW * (3.0 - 2.0 * alignW);
  const double targetScale = 0.74 + alignCurve * 0.26;

  double cutDamp = 1.0;
  double balDrain = 0.0;
  if (align < 0.35 && curSp > 3.6 && !feinting) {
    const double cutStr = std::max(0.0, (0.35 - align) / 1.35) * std::min(1.0, (curSp - 3.6) / 4.2);
    const double plantRate = (hasBall ? 3.8 : 3.1) * cutStr * grip;
    cutDamp = std::exp(-plantRate * dt);
    const double agiSave = 0.55 + (agilityRegate + ctrlStat) / 360.0;
    balDrain = (cutStr * (1.16 - grip) * 2.4 / agiSave) * dt;
  }
  const double spNorm = clamp_val(curSp / 7.5, 0.0, 1.0);
  const double turnMul = (14.2 - 5.8 * spNorm + (ctrlStat / 100.0) * 2.4) * (0.75 + 0.25 * grip);

  out[0] = grip; out[1] = targetScale; out[2] = cutDamp; out[3] = balDrain; out[4] = turnMul;
}

// 17. Match Momentum, Clutch Pressure & Nerves Evaluator
// oppBuf stride 2: [x, z]
// out: [localPress, nervFactor]
inline void eval_match_nerves(double px, double pz, double matchTimeNorm, int scoreDiffAbs,
                              double momentumAbs, double composureStat,
                              const double* oppBuf, int oppCount, double* out) noexcept {
  double press = 0.0;
  for (int i = 0; i < oppCount; ++i) {
    const double d = std::hypot(oppBuf[i * 2] - px, oppBuf[i * 2 + 1] - pz);
    if (d < 3.2) press += 1.0 - d / 3.2;
  }
  press = std::min(1.6, press);
  const double late = clamp_val((matchTimeNorm - 0.7) * 1.5, 0.0, 0.4);
  const double tight = (scoreDiffAbs <= 1) ? 0.15 : 0.0;
  const double comp = clamp_val(composureStat / 100.0, 0.35, 0.99);
  const double nerv = clamp_val((press * 0.55 + late * (tight + momentumAbs * 0.12)) * (1.25 - comp * 0.5), 0.0, 1.0);
  out[0] = press;
  out[1] = nerv;
}

// 18. Lactate Stamina Burn, Recovery & Cramp Risk Model
// out: [nextStamina, nextFatigue, crampRiskRate]
inline void eval_fatigue_step(double stamina, double fatigue, double stamStat, double speed,
                              double sprintBlend, bool sprinting, double dt, double* out) noexcept {
  const double rNorm = clamp_val(stamStat / 100.0, 0.35, 0.99);
  double nextStam = stamina;
  double nextFat = fatigue;
  if (sprinting && speed > 5.0) {
    nextStam = std::max(0.0, stamina - dt * (0.072 - 0.044 * rNorm) * (0.85 + sprintBlend * 0.30));
    nextFat = std::min(0.95, fatigue + dt * 0.0055 * (1.15 - rNorm * 0.45));
  } else {
    nextStam = std::min(1.0, stamina + dt * (speed < 2.0 ? 0.050 : 0.026) * (1.0 - 0.40 * fatigue));
  }
  const double crampRate = (fatigue > 0.72 && nextStam < 0.08) ? 0.08 * (1.15 - rNorm * 0.35) : 0.0;
  out[0] = nextStam;
  out[1] = nextFat;
  out[2] = crampRate;
}

// 19. Predictive Curved Pass & Cross Magnetic Guidance Force
// out: [newVx, newVz, appliedTurn]
inline void solve_pass_guidance(double bx, double bz, double bvx, double bvz,
                                double tx, double tz, double tvx, double tvz,
                                double maxTurnRate, double dt, double* out) noexcept {
  const double hs = std::hypot(bvx, bvz);
  const double px = tx + tvx * 0.16;
  const double pz = tz + tvz * 0.16;
  const double d = std::hypot(px - bx, pz - bz);
  if (hs <= 2.2 || d <= 0.7 || d >= 34.0) {
    out[0] = bvx; out[1] = bvz; out[2] = 0.0;
    return;
  }
  const double err = ang_diff_c20(std::atan2(bvz, bvx), std::atan2(pz - bz, px - bx));
  if (std::abs(err) >= 0.44) {
    out[0] = bvx; out[1] = bvz; out[2] = 0.0;
    return;
  }
  const double turn = clamp_val(err * 2.2 * dt, -maxTurnRate * dt, maxTurnRate * dt);
  const double c = std::cos(turn), s = std::sin(turn);
  out[0] = bvx * c - bvz * s;
  out[1] = bvx * s + bvz * c;
  out[2] = turn;
}

// 20. Biomechanical Foot-Ball Contact & 3D Spin Torque Solver
// surfaceCode: 0=instep, 1=inside, 2=outside, 3=chip, 4=header, 5=sole
// out: [vx, vy, vz, wx, wy, wz, spinY, lift]
inline void solve_foot_contact_pro(double pvx, double pvz, double strStat, double balance,
                                   double bvx, double bvy, double bvz,
                                   double aimAng, double speed, double elev,
                                   int surfCode, double power, double spinSign, double* out) noexcept {
  const double pwr = clamp_val(power, 0.0, 1.0);
  const double bal = clamp_val(balance, 0.25, 1.05);
  const double footMass = 1.35 + (clamp_val(strStat, 40.0, 99.0) / 100.0) * 0.45;
  const double eRest = (surfCode == 1) ? 0.62 : (surfCode == 2) ? 0.70 : (surfCode == 4) ? 0.54 : 0.74;
  const double massFactor = (footMass * (1.0 + eRest)) / (footMass + BallConstants::MASS);

  const double ca = std::cos(aimAng), sa = std::sin(aimAng);
  const double ce = std::cos(elev), se = std::sin(elev);
  const double dirX = ca * ce, dirY = se, dirZ = sa * ce;

  const double bProj = bvx * dirX + bvy * dirY + bvz * dirZ;
  const double targetRel = std::max(0.0, speed - bProj * 0.16);
  const double footSpeed = (targetRel / std::max(0.5, massFactor)) * (0.94 + 0.06 * bal);
  const double imp = massFactor * footSpeed;
  const double outSpeed = clamp_val(imp * (0.95 + 0.08 * pwr), 2.5, 42.0);

  const double vx = dirX * outSpeed + pvx * 0.05;
  const double vy = dirY * outSpeed;
  const double vz = dirZ * outSpeed + pvz * 0.05;

  double latOff = 0.0, vertOff = 0.0;
  if (surfCode == 1) { latOff = (spinSign != 0.0 ? spinSign : 1.0) * 0.028 * (0.5 + 0.5 * pwr); vertOff = -0.008; }
  else if (surfCode == 2) { latOff = (spinSign != 0.0 ? spinSign : 1.0) * 0.036; vertOff = -0.006; }
  else if (surfCode == 3) { vertOff = -0.042; }
  else if (surfCode == 0) { vertOff = (pwr > 0.75) ? 0.014 : -0.004; latOff = spinSign * 0.016; }
  else if (surfCode == 4) { vertOff = (pwr > 0.5) ? 0.018 : -0.012; }

  const double spinTorque = (outSpeed * BallConstants::MASS * 0.24) / BallConstants::INERTIA;
  const double wy = -latOff * spinTorque * 0.16;
  const double wTop = vertOff * spinTorque * 0.18;

  out[0] = vx; out[1] = vy; out[2] = vz;
  out[3] = -sa * wTop;
  out[4] = wy;
  out[5] = ca * wTop;
  out[6] = clamp_val(wy / BallConstants::SPIN_RAD, -1.65, 1.65);
  out[7] = clamp_val(-vertOff * 5.2, -0.45, 0.45);
}

// ---------------------------------------------------------------------------
// 21..50: 30 New Professional C++20 Gameplay, Tactical & Biomechanical Systems
// ---------------------------------------------------------------------------

// 21. Shot Conversion, Keeper Bisector Bluff & Corner-Placement Solver
// out: [optAimZ, optSpeedMul, xgBoost, bluffProb]
inline void solve_shot_conversion_pro(double sx, double sz, double goalX, double aimZ,
                                      double gkX, double gkZ, double gkVz,
                                      double shooterFin, double shooterPow, double shooterCurv,
                                      double power, bool finesse, bool outside, double* out) noexcept {
  const double dx = std::max(1.2, std::abs(goalX - sx));
  const double halfW = PitchConstants::GOAL_HW - 0.34;
  const double nearPostZ = (gkZ >= 0.0) ? -halfW : halfW;
  const double farPostZ = -nearPostZ;
  const double gkDistPostGap = std::abs(farPostZ - gkZ);
  const double gkVelRead = clamp_val(gkVz * 0.28, -1.35, 1.35);
  const double finNorm = clamp_val(shooterFin / 100.0, 0.4, 0.99);
  const double curvNorm = clamp_val(shooterCurv / 100.0, 0.35, 0.99);
  const double powNorm = clamp_val(shooterPow / 100.0, 0.4, 0.99);

  // Pull aim intelligently toward open corner vs keeper lean, respecting user aimZ
  const double openSideZ = (std::abs(gkZ + gkVelRead - farPostZ) > std::abs(gkZ + gkVelRead - nearPostZ))
    ? farPostZ : nearPostZ;
  const double smartW = clamp_val((0.18 + finNorm * 0.24) * (dx > 8.0 ? 1.0 : 0.65), 0.12, 0.45);
  const double optAimZ = clamp_val(std::lerp(aimZ, openSideZ * 0.94, smartW), -halfW, halfW);
  const double speedMul = clamp_val(0.95 + powNorm * 0.08 + (outside ? 0.04 : 0.0) - (finesse ? 0.03 : 0.0), 0.88, 1.10);

  const double angleFactor = clamp_val(1.0 - std::abs(sz) / 24.0, 0.35, 1.0);
  const double gapFactor = clamp_val(gkDistPostGap / (PitchConstants::GOAL_HW * 1.45), 0.25, 1.15);
  const double xgBoost = clamp_val((0.06 + finNorm * 0.14 + (finesse ? curvNorm * 0.06 : 0.0)) * angleFactor * gapFactor * (0.65 + 0.35 * clamp_val(power, 0.0, 1.0)), 0.01, 0.35);
  const double bluffProb = clamp_val(((std::abs(gkZ - optAimZ) > 1.75) ? 0.38 : 0.14) + finNorm * 0.22 + (outside ? 0.10 : 0.0), 0.05, 0.78);

  out[0] = optAimZ;
  out[1] = speedMul;
  out[2] = xgBoost;
  out[3] = bluffProb;
}

// 22. Dynamic Offside Trap Timing & Coordinated Backline Step-Up
// out: [stepUpShift, trapTrigger, offsideMargin]
inline void eval_offside_trap_timing(double ballX, double ballZ, double atkDir, double lineX,
                                     double runnerX, double runnerZ, double runnerVx, double runnerVz,
                                     bool passerKicking, double passDist, double tacLine, double teamSync, double* out) noexcept {
  // atkDir here is defending team's clearance/attack direction; opponent attacks toward -atkDir * HL
  const double oppAtkDir = -atkDir;
  const double oppProgLine = (lineX - runnerX) * oppAtkDir; // <0 means runner is already behind line
  const double runnerToGoalSp = runnerVx * oppAtkDir;
  const double ballDepth = (ballX * oppAtkDir);
  const double latGap = std::abs(ballZ - runnerZ);
  const double safeZone = (ballDepth < 26.0 && ballDepth > -14.0) ? 1.0 : 0.0;

  double stepUp = 0.0;
  double trigger = 0.0;
  if (safeZone > 0.5 && passerKicking && runnerToGoalSp > 2.4 && oppProgLine > -0.35 && oppProgLine < 2.1 && passDist > 9.0) {
    const double syncW = clamp_val(teamSync * 0.75 + tacLine * 0.25, 0.35, 1.15);
    stepUp = oppAtkDir * (-1.0) * clamp_val(1.4 * syncW, 0.4, 2.2); // step away from own goal
    trigger = clamp_val((0.55 + runnerToGoalSp * 0.06 - latGap * 0.012) * syncW, 0.15, 1.0);
  } else if (oppProgLine < 0.8 && runnerToGoalSp > 4.0) {
    stepUp = oppAtkDir * 1.8; // runner already breaking: drop fast!
  }
  out[0] = stepUp;
  out[1] = trigger;
  out[2] = oppProgLine;
}

// 23. Whipped, Floated & Cutback Cross Trajectory Solver
// crossMode: 0=whip, 1=float, 2=cutback
// out: [aimX, aimY, aimZ, speed, spinY]
inline void solve_cross_trajectory_pro(double sx, double sz, double tx, double tz,
                                       double tvx, double tvz, double gkX, double gkZ,
                                       int boxDefenders, double crossStat, double curveStat,
                                       int crossMode, double* out) noexcept {
  const double crossNorm = clamp_val(crossStat / 100.0, 0.4, 0.99);
  const double curvNorm = clamp_val(curveStat / 100.0, 0.35, 0.99);
  const double dEst = std::hypot(tx - sx, tz - sz);
  const double baseSp = (crossMode == 2) ? clamp_val(15.5 + dEst * 0.26, 14.0, 23.0)
                      : (crossMode == 0) ? clamp_val(18.5 + dEst * 0.22, 16.5, 25.5)
                      : clamp_val(15.0 + dEst * 0.20, 14.0, 22.0);
  const double flightT = clamp_val(dEst / std::max(8.0, baseSp), 0.25, 1.35);

  double aimX = tx + tvx * flightT * 0.72;
  double aimZ = tz + tvz * flightT * 0.72;
  // Pull slightly away from GK claim radius unless cutback
  const double dGk = std::hypot(aimX - gkX, aimZ - gkZ);
  if (crossMode != 2 && dGk < 4.8 && dGk > 0.1) {
    const double push = (4.8 - dGk) * 0.55;
    aimX += ((aimX - gkX) / dGk) * push;
    aimZ += ((aimZ - gkZ) / dGk) * push;
  }
  if (crossMode == 2) {
    // Low cutback toward penalty spot pocket away from defenders
    const double dirGoal = (sx > 0.0) ? 1.0 : -1.0;
    aimX = dirGoal * (PitchConstants::HL - 11.2);
    aimZ = clamp_val(aimZ * 0.72, -6.5, 6.5);
  }
  aimX = clamp_val(aimX, -PitchConstants::HL + 1.5, PitchConstants::HL - 1.5);
  aimZ = clamp_val(aimZ, -PitchConstants::BOX_HW + 2.0, PitchConstants::BOX_HW - 2.0);

  const double congestion = clamp_val(static_cast<double>(boxDefenders) * 0.18, 0.0, 0.85);
  const double aimY = (crossMode == 2) ? 0.18 : (crossMode == 0 ? 1.85 + congestion * 0.35 : 2.55 + congestion * 0.45);
  const double sideSign = (sz >= 0.0) ? -1.0 : 1.0;
  const double spinY = (crossMode == 2) ? sideSign * 0.15 : sideSign * (0.45 + curvNorm * 0.58) * (crossMode == 0 ? 1.0 : 0.72);
  const double speed = clamp_val(baseSp * (0.94 + crossNorm * 0.10), 13.5, 27.0);

  out[0] = aimX;
  out[1] = aimY;
  out[2] = aimZ;
  out[3] = speed;
  out[4] = spinY;
}

// 24. 360-Degree Dribble Evasion Cone & Close-Control Corridor Solver
// oppBuf stride 4: [x, z, vx, vz]
// out: [exitDirX, exitDirZ, feintUrgency, tetherTightness]
inline void eval_dribble_evasion_cone(double px, double pz, double vx, double vz,
                                      double atkDir, double goalX, double dribStat, double agiStat,
                                      const double* oppBuf, int oppCount, double* out) noexcept {
  const double dribNorm = clamp_val(dribStat / 100.0, 0.4, 0.99);
  const double agiNorm = clamp_val(agiStat / 100.0, 0.4, 0.99);
  const double toGoalX = goalX - px;
  const double toGoalZ = -pz * 0.55;
  const double gNorm = std::max(0.01, std::hypot(toGoalX, toGoalZ));
  const double gUx = toGoalX / gNorm;
  const double gUz = toGoalZ / gNorm;

  double bestScore = -1e9;
  double bestUx = atkDir;
  double bestUz = 0.0;
  double nearestOpp = 99.0;

  constexpr int SECTORS = 16;
  constexpr double TWO_PI = 2.0 * std::numbers::pi_v<double>;
  for (int s = 0; s < SECTORS; ++s) {
    const double ang = (TWO_PI * s) / SECTORS;
    const double ux = std::cos(ang);
    const double uz = std::sin(ang);
    double score = (ux * gUx + uz * gUz) * 1.45 + (ux * atkDir) * 0.75;
    if (std::abs(px + ux * 4.0) > PitchConstants::HL - 2.0) score -= 2.2;
    if (std::abs(pz + uz * 4.0) > PitchConstants::HW - 2.0) score -= 2.2;

    const double curSp = std::hypot(vx, vz);
    if (curSp > 0.4) score += ((vx * ux + vz * uz) / curSp) * 0.35;

    for (int i = 0; i < oppCount; ++i) {
      const double ox = oppBuf[i * 4] - px;
      const double oz = oppBuf[i * 4 + 1] - pz;
      const double d = std::hypot(ox, oz);
      if (d < nearestOpp) nearestOpp = d;
      if (d > 8.5 || d < 1e-4) continue;
      const double ovx = oppBuf[i * 4 + 2];
      const double ovz = oppBuf[i * 4 + 3];
      const double pxFuture = ox + ovx * 0.25;
      const double pzFuture = oz + ovz * 0.25;
      const double df = std::max(0.25, std::hypot(pxFuture, pzFuture));
      const double coneDot = (pxFuture * ux + pzFuture * uz) / df;
      if (coneDot > 0.25) {
        score -= (coneDot - 0.25) * (5.2 / std::max(0.75, df));
      }
      if (d < 2.2) score -= (2.2 - d) * 0.85 * std::max(0.0, (ox * ux + oz * uz) / d);
    }
    if (score > bestScore) {
      bestScore = score;
      bestUx = ux;
      bestUz = uz;
    }
  }

  const double feintUrgency = clamp_val((3.2 - nearestOpp) / 2.2 * (0.85 + agiNorm * 0.25), 0.0, 1.0);
  const double tether = clamp_val(0.55 + dribNorm * 0.35 + (nearestOpp < 3.0 ? 0.14 : 0.0), 0.55, 1.08);
  out[0] = bestUx;
  out[1] = bestUz;
  out[2] = feintUrgency;
  out[3] = tether;
}

// 25. Give-and-Go One-Two Wall Pass Pocket & Half-Space Runner Solver
// out: [wallX, wallZ, runX, runZ, quality]
inline void solve_one_two_wall_pass(double px, double pz, double mateX, double mateZ,
                                    double mateVx, double mateVz, double defX, double defZ,
                                    double atkDir, double passStat, double visionStat, double* out) noexcept {
  const double dMate = std::hypot(mateX - px, mateZ - pz);
  const double passNorm = clamp_val(passStat / 100.0, 0.4, 0.99);
  const double visNorm = clamp_val(visionStat / 100.0, 0.4, 0.99);
  const double wallX = clamp_val(mateX + mateVx * 0.24, -PitchConstants::HL + 2.0, PitchConstants::HL - 2.0);
  const double wallZ = clamp_val(mateZ + mateVz * 0.24, -PitchConstants::HW + 2.0, PitchConstants::HW - 2.0);

  // Target pocket behind nearest pressing defender on passer's opposite flank
  const double sideOffset = (defZ - pz >= 0.0) ? -3.4 : 3.4;
  const double runDist = clamp_val(7.5 + dMate * 0.45, 6.5, 16.0);
  const double runX = clamp_val(px + atkDir * runDist, -PitchConstants::HL + 3.0, PitchConstants::HL - 3.0);
  const double runZ = clamp_val(pz + sideOffset * 0.85, -PitchConstants::HW + 2.5, PitchConstants::HW - 2.5);

  const double dDef = std::hypot(defX - runX, defZ - runZ);
  const double spaceQ = clamp_val(dDef / 6.5, 0.1, 1.0);
  const double distQ = clamp_val(1.0 - std::abs(dMate - 11.0) / 18.0, 0.2, 1.0);
  const double quality = clamp_val(spaceQ * 0.55 + distQ * 0.25 + (passNorm + visNorm) * 0.12, 0.0, 1.0);

  out[0] = wallX;
  out[1] = wallZ;
  out[2] = runX;
  out[3] = runZ;
  out[4] = quality;
}

// 26. Biomechanical Body Lean, Centrifugal Banking & Turn Slip Model
// out: [nextLean, latSlipX, latSlipZ, turnBonus]
inline void solve_body_lean_inertia(double vx, double vz, double wantVx, double wantVz,
                                    double mass, double agiStat, double balStat,
                                    double turfGrip, double curLean, double dt, double* out) noexcept {
  const double sp = std::hypot(vx, vz);
  const double wsp = std::hypot(wantVx, wantVz);
  double targetLean = 0.0;
  double latX = 0.0, latZ = 0.0;
  if (sp > 1.2 && wsp > 0.6) {
    const double cross = (vx * wantVz - vz * wantVx) / std::max(0.1, sp * wsp);
    const double cenFactor = clamp_val((sp * sp) / (14.5 * std::max(0.5, turfGrip)), 0.0, 1.2);
    targetLean = clamp_val(cross * 0.44 * cenFactor, -0.52, 0.52);

    const double gripSave = clamp_val(turfGrip * (0.72 + (balStat + agiStat) / 620.0), 0.45, 1.15);
    const double slipMag = std::max(0.0, std::abs(cross) * sp * (1.08 - gripSave) * 0.18);
    // Lateral direction perpendicular to velocity
    const double ux = vx / sp, uz = vz / sp;
    const double signC = (cross >= 0.0) ? -1.0 : 1.0;
    latX = -uz * signC * slipMag;
    latZ = ux * signC * slipMag;
  }
  const double massInertia = clamp_val(76.0 / std::max(55.0, mass), 0.78, 1.15);
  const double blend = clamp_val(1.0 - std::exp(-9.5 * massInertia * dt), 0.0, 1.0);
  const double nextLean = std::lerp(curLean, targetLean, blend);
  const double turnBonus = clamp_val(1.0 + std::abs(nextLean) * 0.28 + (agiStat - 70.0) * 0.0025, 0.85, 1.26);

  out[0] = nextLean;
  out[1] = latX;
  out[2] = latZ;
  out[3] = turnBonus;
}

// 27. Referee Advantage Continuation Value Evaluator
// out: [holdAdvantage, advantageDuration, playOnValue]
inline void eval_advantage_play_pro(double foulX, double foulZ, double atkDir,
                                    double carrierVx, double carrierVz, double severity,
                                    double foulZoneDanger, int nearbyAtk, int nearbyDef,
                                    double nearestDefDist, double matchTimeNorm, double* out) noexcept {
  const double forwardSp = carrierVx * atkDir;
  const double progX = clamp_val((foulX * atkDir + PitchConstants::HL) / (2.0 * PitchConstants::HL), 0.0, 1.0);
  const double supportRatio = clamp_val(static_cast<double>(nearbyAtk + 1) / std::max(1.0, static_cast<double>(nearbyDef + 1)), 0.35, 2.0);
  const double clearSpace = clamp_val(nearestDefDist / 4.5, 0.15, 1.25);

  double val = (0.35 * clamp_val(forwardSp / 6.5, 0.0, 1.2) + 0.32 * progX + 0.25 * clearSpace) * supportRatio;
  val -= clamp_val(foulZoneDanger * 0.35, 0.0, 0.45); // Inside penalty box / prime FK spot: whistle more likely
  if (severity >= 2.8) val *= 0.22; // Reckless/red challenge usually stops immediately
  if (matchTimeNorm > 0.90) val *= 1.08;

  const bool hold = (val > 0.44 && severity < 2.95);
  const double advDur = hold ? clamp_val(1.8 + val * 1.4, 1.6, 3.8) : 0.0;

  out[0] = hold ? 1.0 : 0.0;
  out[1] = advDur;
  out[2] = clamp_val(val, 0.0, 1.5);
}

// 28. Referee Personality, Persistent Infringement & Card Escalation
// out: [foulProbMul, cardLevel(0=none,1=warn,2=yel,3=red), advWindow, talkPause]
inline void eval_referee_personality_call(double strictness, double matchTimeNorm, int scoreDiffAbs,
                                          double foulSeverity, int prevFouls, int prevYellows,
                                          bool inBox, bool lastMan, double crowdHeat, double* out) noexcept {
  const double strict = clamp_val(strictness, 0.4, 1.5);
  const double foulProbMul = clamp_val((0.88 + strict * 0.24) * (inBox ? 0.86 : 1.0) * (1.0 + crowdHeat * 0.06), 0.72, 1.38);

  double score = foulSeverity * (0.85 + strict * 0.28) + prevFouls * 0.24 + prevYellows * 0.95;
  if (lastMan) score += 1.55;
  if (matchTimeNorm > 0.82 && scoreDiffAbs <= 1) score += 0.18;
  if (inBox && foulSeverity < 2.0) score -= 0.15;

  double card = 0.0;
  if (score >= 3.25 || prevYellows >= 1 && score >= 2.35 || (lastMan && foulSeverity >= 1.85)) card = 3.0;
  else if (score >= 2.15) card = 2.0;
  else if (score >= 1.55) card = 1.0;

  const double advWin = clamp_val(2.6 - strict * 0.45, 1.5, 3.2);
  const double talkPause = (card >= 2.0) ? clamp_val(1.1 + (card == 3.0 ? 0.55 : 0.0), 1.0, 2.0) : 0.0;

  out[0] = foulProbMul;
  out[1] = card;
  out[2] = advWin;
  out[3] = talkPause;
}

// 29. Sweeper-Keeper Intercept Race & Box-Boundary Clearance Logic
// out: [raceMargin, shouldSweep, targetX, targetZ]
inline void solve_gk_sweeper_intercept(double gkX, double gkZ, double goalX,
                                       double bx, double bz, double bvx, double bvz,
                                       double runnerX, double runnerZ, double runnerSp,
                                       double gkSpeed, double gkAnticip, double* out) noexcept {
  const double anticip = clamp_val(gkAnticip / 100.0, 0.4, 0.99);
  const double tAhead = 0.55 + anticip * 0.25;
  const double predX = clamp_val(bx + bvx * tAhead, -PitchConstants::HL + 0.8, PitchConstants::HL - 0.8);
  const double predZ = clamp_val(bz + bvz * tAhead, -PitchConstants::BOX_HW, PitchConstants::BOX_HW);

  const double dGk = std::hypot(predX - gkX, predZ - gkZ);
  const double dRun = std::hypot(predX - runnerX, predZ - runnerZ);
  const double gkEta = dGk / std::max(4.5, gkSpeed);
  const double runEta = dRun / std::max(5.0, runnerSp);
  const double margin = runEta - gkEta;

  const double distFromGoal = std::abs(predX - goalX);
  const bool looseForward = ((predX - gkX) * (goalX > 0.0 ? -1.0 : 1.0)) > 0.0;
  const bool shouldSweep = looseForward && distFromGoal < 30.0 && std::abs(predZ) < 18.0 && margin > (0.14 - anticip * 0.10);

  out[0] = margin;
  out[1] = shouldSweep ? 1.0 : 0.0;
  out[2] = predX;
  out[3] = predZ;
}

// 30. Goalkeeper Counter-Attack Vision & Distribution Selector
// mateBuf stride 5: [x, z, vx, vz, oppDist]
// out: [bestIdx, distMode(0=throw,1=pass,2=dropkick), leadX, leadZ]
inline void solve_gk_distribution_vision(double gkX, double gkZ, double atkDir, double pressDist,
                                         const double* mateBuf, int mateCount,
                                         double kickStat, double visionStat, double* out) noexcept {
  const double visNorm = clamp_val(visionStat / 100.0, 0.4, 0.99);
  const double kickNorm = clamp_val(kickStat / 100.0, 0.4, 0.99);
  int bestIdx = -1;
  double bestScore = -1e9;
  double bestLeadX = gkX + atkDir * 24.0;
  double bestLeadZ = gkZ * 0.5;
  int bestMode = 2;

  for (int i = 0; i < mateCount; ++i) {
    const double mx = mateBuf[i * 5];
    const double mz = mateBuf[i * 5 + 1];
    const double mvx = mateBuf[i * 5 + 2];
    const double mvz = mateBuf[i * 5 + 3];
    const double oppD = mateBuf[i * 5 + 4];
    const double d = std::hypot(mx - gkX, mz - gkZ);
    const double prog = (mx - gkX) * atkDir;
    if (d < 4.5 || prog < -2.0) continue;

    const int mode = (d < 20.0 && pressDist > 5.0) ? 0 : (d < 28.0 ? 1 : 2);
    const double safeW = clamp_val(oppD / 7.5, 0.15, 1.35);
    const double rangeBonus = (mode == 2) ? (kickNorm * 0.65) : (mode == 0 ? 0.85 : 0.72);
    const double counterBonus = clamp_val(prog / 38.0, 0.0, 1.2) * (0.65 + visNorm * 0.55);
    const double score = safeW * 1.35 + counterBonus + rangeBonus - (d > 48.0 ? 0.4 : 0.0);

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
      bestMode = mode;
      const double leadT = clamp_val(d / (mode == 2 ? 22.0 : 15.0), 0.15, 0.85);
      bestLeadX = clamp_val(mx + mvx * leadT, -PitchConstants::HL + 2.5, PitchConstants::HL - 2.5);
      bestLeadZ = clamp_val(mz + mvz * leadT, -PitchConstants::HW + 2.5, PitchConstants::HW - 2.5);
    }
  }
  out[0] = static_cast<double>(bestIdx);
  out[1] = static_cast<double>(bestMode);
  out[2] = bestLeadX;
  out[3] = bestLeadZ;
}

// 31. Corner Kick Routine Delivery & Near/Far-Post Aerial Selector
// mateBuf stride 4: [x, z, headStat, oppDist]
// out: [targetIdx, aimX, aimZ, loft, whipSpin]
inline void solve_corner_routine_pro(double cornerX, double cornerZ, double goalX, double atkDir,
                                     int sideSign, double gkX, double gkZ,
                                     const double* mateBuf, int mateCount,
                                     double cornerStat, double* out) noexcept {
  const double cNorm = clamp_val(cornerStat / 100.0, 0.4, 0.99);
  int bestIdx = -1;
  double bestScore = -1e9;
  double bestX = goalX - atkDir * 8.5;
  double bestZ = -sideSign * 1.4;

  for (int i = 0; i < mateCount; ++i) {
    const double mx = mateBuf[i * 4];
    const double mz = mateBuf[i * 4 + 1];
    const double headS = clamp_val(mateBuf[i * 4 + 2] / 100.0, 0.4, 0.99);
    const double oppD = mateBuf[i * 4 + 3];
    const double distGoal = std::hypot(mx - goalX, mz);
    if (distGoal > 21.0) continue;

    const double dGk = std::hypot(mx - gkX, mz - gkZ);
    const double gkSafe = clamp_val((dGk - 2.2) / 4.5, 0.15, 1.1);
    const double spotScore = (1.0 - distGoal / 22.0) * 1.15 + headS * 0.95 + clamp_val(oppD / 4.0, 0.1, 1.0) * 0.85 + gkSafe * 0.65;
    if (spotScore > bestScore) {
      bestScore = spotScore;
      bestIdx = i;
      bestX = mx;
      bestZ = mz;
    }
  }
  // Nudge slightly out of keeper clutch radius
  const double dg = std::hypot(bestX - gkX, bestZ - gkZ);
  if (dg < 3.6 && dg > 0.1) {
    bestX += ((bestX - gkX) / dg) * (3.6 - dg) * 0.65;
    bestZ += ((bestZ - gkZ) / dg) * (3.6 - dg) * 0.65;
  }
  const double dCorner = std::hypot(bestX - cornerX, bestZ - cornerZ);
  const double loft = clamp_val(0.24 + (dCorner / 34.0) * 0.16, 0.22, 0.42);
  const double whipSpin = static_cast<double>(-sideSign) * (0.55 + cNorm * 0.52);

  out[0] = static_cast<double>(bestIdx);
  out[1] = clamp_val(bestX, -PitchConstants::HL + 1.2, PitchConstants::HL - 1.2);
  out[2] = clamp_val(bestZ, -PitchConstants::BOX_HW + 2.0, PitchConstants::BOX_HW - 2.0);
  out[3] = loft;
  out[4] = whipSpin;
}

// 32. Penalty Kick Stutter-Step & GK Early-Dive Mindgame Solver
// out: [targetZ, targetY, powerMul, gkEarlyLean]
inline void solve_penalty_mindgame(double penStat, double compStat, double gkRefl, double gkRead,
                                   double matchPressure, bool stutter, double aimBias, double randU, double* out) noexcept {
  const double penNorm = clamp_val(penStat / 100.0, 0.4, 0.99);
  const double compNorm = clamp_val(compStat / 100.0, 0.4, 0.99);
  const double readNorm = clamp_val(gkRead / 100.0, 0.35, 0.99);
  const double reflNorm = clamp_val(gkRefl / 100.0, 0.4, 0.99);

  const double pressNoise = matchPressure * (1.0 - compNorm) * 0.32;
  const double corner = (aimBias != 0.0) ? clamp_val(aimBias, -1.0, 1.0) : ((randU >= 0.5 ? 1.0 : -1.0) * (0.68 + penNorm * 0.25));
  const double targetZ = clamp_val(corner * (PitchConstants::GOAL_HW - 0.42) + (randU - 0.5) * pressNoise, -PitchConstants::GOAL_HW + 0.3, PitchConstants::GOAL_HW - 0.3);
  const double targetY = clamp_val(0.35 + (penNorm * 0.65 + (stutter ? -0.18 : 0.22)) * (0.5 + randU * 0.7), 0.25, 1.88);
  const double powerMul = clamp_val((stutter ? 0.88 : 1.04) + penNorm * 0.08 - pressNoise * 0.1, 0.82, 1.14);
  const double gkEarlyLean = (stutter && (1.0 - readNorm) > 0.28)
    ? ((randU > 0.42 ? -1.0 : 1.0) * clamp_val(0.65 + (1.0 - reflNorm) * 0.3, 0.4, 1.0))
    : ((randU - 0.5) * 0.4 * readNorm);

  out[0] = targetZ;
  out[1] = targetY;
  out[2] = powerMul;
  out[3] = gkEarlyLean;
}

// 33. Transition Counter-Attack Trigger & Fast-Break Detector
// out: [triggerProb, breakUrgency, sprintBoost]
inline void eval_counter_attack_trigger(double ballX, double ballZ, double atkDir,
                                        int atkAhead, int defBehind, double carrierSp,
                                        double openLaneWidth, double tacCounter, double* out) noexcept {
  const double behindFrac = (atkAhead + defBehind > 0)
    ? static_cast<double>(atkAhead) / static_cast<double>(atkAhead + defBehind + 1)
    : 0.4;
  const double ownHalfBonus = ((ballX * atkDir) < 8.0) ? 1.22 : 0.88;
  const double laneW = clamp_val(openLaneWidth / 14.0, 0.2, 1.25);
  const double raw = (behindFrac * 0.68 + laneW * 0.34 + clamp_val(carrierSp / 8.0, 0.0, 0.4)) * ownHalfBonus * clamp_val(tacCounter, 0.4, 1.45);
  const double trig = clamp_val(raw, 0.0, 1.0);
  const double urgency = clamp_val((trig - 0.25) * 1.35, 0.0, 1.0);
  const double spBoost = 1.0 + urgency * 0.075;

  out[0] = trig;
  out[1] = urgency;
  out[2] = spBoost;
}

// 34. Defensive Block Compactness Squeeze Solver
// out: [targetX, targetZ, squeezeFactor]
inline void solve_defensive_compactness(double ballX, double ballZ, double atkDir,
                                        double anchorX, double anchorZ, double lineX,
                                        double widthScale, double compactScale, double ballSideWeight, double* out) noexcept {
  const double comp = clamp_val(compactScale, 0.55, 1.45);
  const double wid = clamp_val(widthScale, 0.55, 1.35);
  const double ballSideBias = clamp_val(ballSideWeight, 0.0, 0.65);

  const double squeezeZ = anchorZ * (0.86 / comp) * wid;
  const double shiftZ = std::lerp(squeezeZ, ballZ * 0.52, ballSideBias);
  const double clampZ = clamp_val(shiftZ, -PitchConstants::HW + 2.5, PitchConstants::HW - 2.5);

  const double vertComp = clamp_val((anchorX - lineX) * (0.94 / comp), -26.0, 26.0);
  const double targetX = clamp_val(lineX + vertComp + (ballX - lineX) * 0.06 * atkDir, -PitchConstants::HL + 3.0, PitchConstants::HL - 3.0);

  out[0] = targetX;
  out[1] = clampZ;
  out[2] = clamp_val(comp * (1.0 - std::abs(ballZ) / 68.0 * 0.15), 0.55, 1.40);
}

// 35. Man-Marking Cover-Shadow & Passing-Lane Blocker
// out: [shadowX, shadowZ, laneBlockScore]
inline void eval_man_marking_shadow(double defX, double defZ, double carrierX, double carrierZ,
                                    double markX, double markZ, double goalX,
                                    double defStat, double tacTightness, double* out) noexcept {
  const double defNorm = clamp_val(defStat / 100.0, 0.4, 0.99);
  const double tight = clamp_val(tacTightness, 0.4, 1.45);

  // Blend goal-side screening vector with ball-to-target passing lane interception vector
  const double cx = carrierX - markX, cz = carrierZ - markZ;
  const double dc = std::max(0.2, std::hypot(cx, cz));
  const double gx = goalX - markX, gz = -markZ * 0.55;
  const double dg = std::max(0.2, std::hypot(gx, gz));

  const double laneW = clamp_val(0.32 + defNorm * 0.25, 0.25, 0.60);
  double sx = (cx / dc) * laneW + (gx / dg) * (1.0 - laneW);
  double sz = (cz / dc) * laneW + (gz / dg) * (1.0 - laneW);
  const double sl = std::max(0.01, std::hypot(sx, sz));
  sx /= sl; sz /= sl;

  const double cushion = clamp_val(2.35 / tight - defNorm * 0.55, 0.95, 3.10);
  const double targetX = clamp_val(markX + sx * cushion, -PitchConstants::HL + 2.0, PitchConstants::HL - 2.0);
  const double targetZ = clamp_val(markZ + sz * cushion, -PitchConstants::HW + 2.0, PitchConstants::HW - 2.0);

  const double distToShadow = std::hypot(targetX - defX, targetZ - defZ);
  const double blockScore = clamp_val(1.0 - distToShadow / 6.0, 0.0, 1.0);

  out[0] = targetX;
  out[1] = targetZ;
  out[2] = blockScore;
}

// 36. Biomechanical Header Whip, Neck Leverage & Downward Bounce Solver
// out: [vx, vy, vz, bounceSpin]
inline void solve_header_redirect_pro(double headStat, double jumpTiming,
                                      double ballVx, double ballVy, double ballVz,
                                      double aimAng, double power, double contestPress,
                                      double strStat, double* out,
                                      double impactRelY = 0.0, double jumpBoost = 1.0) noexcept {
  const double hNorm = clamp_val(headStat / 100.0, 0.4, 0.99);
  const double sNorm = clamp_val(strStat / 100.0, 0.4, 0.99);
  const double timing = clamp_val(jumpTiming, 0.50, 1.08);
  const double pwr = clamp_val(power, 0.15, 1.0);
  const double pressPenalty = clamp_val(contestPress * 0.18, 0.0, 0.26);
  const double ca = std::cos(aimAng), sa = std::sin(aimAng);

  // Forehead sweet-spot vs grazing high/low impact & neck whip angle relative to incoming ball
  const double inSp = std::hypot(ballVx, ballVz);
  const double whipDot = inSp > 1.0 ? clamp_val((-ballVx * ca - ballVz * sa) / inSp, -1.0, 1.0) : 0.3;
  const double neckSnap = 0.86 + std::max(0.0, whipDot) * 0.26;
  const double sweetHit = clamp_val(1.0 - std::abs(impactRelY) * 0.58, 0.68, 1.06);
  const double jMul = clamp_val(jumpBoost, 0.85, 1.24);

  const double incomingMom = inSp * (0.20 + std::max(0.0, whipDot) * 0.14);
  const double exitSpeed = clamp_val((10.8 + pwr * 8.2 + incomingMom) * (0.82 + hNorm * 0.22 + sNorm * 0.10) * timing * neckSnap * sweetHit * jMul * (1.0 - pressPenalty), 7.8, 25.5);
  // Impact height & neck angle steer downward spike vs glancing flick upward
  const double heightBias = clamp_val(-impactRelY * 3.4, -1.8, 2.2);
  const double vy = clamp_val(-1.7 + (1.0 - pwr) * 3.6 + heightBias + pressPenalty * 4.0 - std::max(0.0, ballVy) * 0.16, -4.4, 5.4);

  out[0] = ca * exitSpeed;
  out[1] = vy;
  out[2] = sa * exitSpeed;
  out[3] = clamp_val(0.28 + hNorm * 0.26 * (vy < 0.0 ? 1.0 : 0.45) + (1.0 - std::abs(whipDot)) * 0.18, 0.1, 0.72);
}

// 37. Volley, Half-Volley & Scissor Timing Strike Solver
// out: [hitType(0=ground,1=half,2=volley,3=scissor), powerMul, dipSpin, errorRad]
inline void solve_volley_halfvolley_pro(double ballY, double ballVy,
                                        double volStat, double balStat, double techStat,
                                        double relAngle, double power, double* out) noexcept {
  const double vNorm = clamp_val(volStat / 100.0, 0.4, 0.99);
  const double bNorm = clamp_val(balStat / 100.0, 0.4, 0.99);
  const double tNorm = clamp_val(techStat / 100.0, 0.4, 0.99);

  int hitType = 0;
  if (ballY > 1.42 && std::abs(relAngle) > 1.45) hitType = 3; // Overhead / scissor
  else if (ballY > 0.56) hitType = 2;                        // Clean volley
  else if (ballY > 0.22 && std::abs(ballVy) > 0.8) hitType = 1; // Half-volley

  const double timingBonus = (hitType == 1) ? 1.08 : (hitType == 2 ? 1.04 : (hitType == 3 ? 1.10 : 1.0));
  const double powerMul = clamp_val(timingBonus * (0.88 + vNorm * 0.16 + bNorm * 0.06) * (0.78 + clamp_val(power, 0.0, 1.0) * 0.28), 0.78, 1.24);
  const double dipSpin = (hitType == 2 || hitType == 1) ? clamp_val(0.18 + tNorm * 0.28, 0.12, 0.48) : 0.06;
  const double baseErr = (hitType == 0) ? 0.04 : (hitType == 1 ? 0.06 : (hitType == 2 ? 0.09 : 0.14));
  const double errorRad = clamp_val(baseErr * (1.35 - (vNorm + tNorm) * 0.45), 0.015, 0.24);

  out[0] = static_cast<double>(hitType);
  out[1] = powerMul;
  out[2] = dipSpin;
  out[3] = errorRad;
}

// 38. Shielding Carrier Pivot Leverage & Arm-Bar Roll Solver
// out: [pivotAng, stealBlockMul, rollOutDirX, rollOutDirZ]
inline void solve_shielding_pivot_pro(double px, double pz, double tx, double tz,
                                      double atkDir, double strStat, double balStat,
                                      double stamina, double pressForce, double* out) noexcept {
  const double sNorm = clamp_val(strStat / 100.0, 0.4, 0.99);
  const double bNorm = clamp_val(balStat / 100.0, 0.4, 0.99);
  const double dx = tx - px, dz = tz - pz;
  const double d = std::max(0.1, std::hypot(dx, dz));
  // Orient back toward tackler so body seals ball
  const double awayAng = std::atan2(-dz, -dx);
  const double stealBlock = clamp_val(0.32 + (sNorm * 0.34 + bNorm * 0.22) * (0.65 + clamp_val(stamina, 0.1, 1.0) * 0.35) - pressForce * 0.12, 0.20, 0.88);
  // Roll-out escape vector perpendicular to pressure angled slightly forward
  const double perpZ = (dz >= 0.0) ? -1.0 : 1.0;
  double rx = atkDir * 0.55 - (dx / d) * 0.35;
  double rz = perpZ * 0.78;
  const double rl = std::max(0.01, std::hypot(rx, rz));
  out[0] = awayAng;
  out[1] = stealBlock;
  out[2] = rx / rl;
  out[3] = rz / rl;
}

// 39. Skill Move & Feint Ankle-Breaker Outcome Evaluator
// out: [stunDur, nutmegProb, burstMul, loseProb]
inline void eval_skill_move_outcome(int skillId, double dribStat, double agiStat,
                                    double defStat, double defVx, double defVz,
                                    double px, double pz, double dx, double dz,
                                    double timingQ, double* out) noexcept {
  const double dribN = clamp_val(dribStat / 100.0, 0.4, 0.99);
  const double agiN = clamp_val(agiStat / 100.0, 0.4, 0.99);
  const double defN = clamp_val(defStat / 100.0, 0.4, 0.99);
  const double dist = std::hypot(dx - px, dz - pz);
  const double defSp = std::hypot(defVx, defVz);

  // Fast moving defenders get committed more easily when tricked at 1.4..3.2m
  const double sweetDist = clamp_val(1.0 - std::abs(dist - 2.1) / 2.2, 0.0, 1.0);
  const double momentumTrap = clamp_val(defSp / 6.2, 0.15, 1.25);
  const double skillDiff = (dribN * 0.58 + agiN * 0.42) - defN * 0.76 + timingQ * 0.25;
  const double stun = clamp_val((0.35 + skillDiff * 0.55) * sweetDist * (0.65 + momentumTrap * 0.45) + (skillId % 3 == 0 ? 0.08 : 0.0), 0.10, 1.15);
  const double nutmeg = clamp_val((0.12 + skillDiff * 0.28) * sweetDist * (skillId == 2 || skillId == 5 ? 1.4 : 1.0), 0.02, 0.48);
  const double burst = clamp_val(1.06 + agiN * 0.18 + timingQ * 0.06, 1.02, 1.32);
  const double lose = clamp_val(0.24 - skillDiff * 0.30 + (dist < 1.0 ? 0.18 : 0.0), 0.03, 0.55);

  out[0] = stun;
  out[1] = nutmeg;
  out[2] = burst;
  out[3] = lose;
}

// 40. Squad Stamina Budgeting, Pressing Cap & Substitution Urgency
// out: [sprintBudget, pressCap, subUrgency]
inline void eval_stamina_recovery_budget(double stamina, double fatigue, double matchTimeNorm,
                                         int scoreDiff, double teamStamAvg, double tacPressing,
                                         bool inPossession, bool transition, double* out) noexcept {
  const double reserve = clamp_val(stamina * (1.0 - fatigue * 0.35), 0.05, 1.0);
  double urge = 0.0;
  if (transition) urge += 0.28;
  if (scoreDiff < 0 && matchTimeNorm > 0.65) urge += 0.26;
  else if (scoreDiff > 0 && matchTimeNorm > 0.75 && inPossession) urge -= 0.16;

  const double sprintBudget = clamp_val(reserve * 0.92 + urge + (matchTimeNorm > 0.85 ? 0.14 : 0.0), 0.22, 1.0);
  const double pressCap = clamp_val(tacPressing * (0.55 + teamStamAvg * 0.55) + (transition ? 0.18 : 0.0), 0.35, 1.25);
  const double subUrg = clamp_val((1.0 - stamina) * 0.55 + fatigue * 0.65 + (matchTimeNorm > 0.60 ? 0.15 : -0.25), 0.0, 1.0);

  out[0] = sprintBudget;
  out[1] = pressCap;
  out[2] = subUrg;
}

// 41. Dynamic Stadium Crowd Momentum Wave & Clutch Boost
// out: [nextMom, crowdIntensity, hostBoost]
inline void eval_crowd_momentum_wave(double curMom, double eventImp, double homeAdvantage,
                                     double timeNorm, int scoreDiff, double dt, double* out) noexcept {
  const double decay = std::exp(-0.085 * std::max(0.0, dt));
  const double clutchScale = 1.0 + clamp_val((timeNorm - 0.68) * 1.4, 0.0, 0.45) + (std::abs(scoreDiff) <= 1 ? 0.18 : 0.0);
  const double nextMom = clamp_val(curMom * decay + eventImp * clutchScale, -1.0, 1.0);
  const double crowd = clamp_val(0.32 + std::abs(nextMom) * 0.55 + (timeNorm > 0.80 ? 0.15 : 0.0), 0.2, 1.0);
  const double host = clamp_val(homeAdvantage * (0.04 + nextMom * 0.05), -0.06, 0.10);

  out[0] = nextMom;
  out[1] = crowd;
  out[2] = host;
}

// 42. Weather Aerodynamics, Altitude Density & Wind Gust Modulator
// weatherCode: 0=clear, 1=humid, 2=rain, 3=windy
// out: [airDensity, turfGrip, turfMoisture, windX, windZ]
inline void solve_weather_ball_aero(int weatherCode, double altitudeKm, double tempC,
                                    double baseWindX, double baseWindZ, double gustPhase, double* out) noexcept {
  const double altScale = std::exp(-clamp_val(altitudeKm, 0.0, 4.0) * 0.118);
  const double tempScale = 288.15 / std::max(245.0, 273.15 + tempC);
  const double airDensity = clamp_val(altScale * tempScale * (weatherCode == 1 ? 0.985 : 1.01), 0.62, 1.15);

  const double moisture = (weatherCode == 2) ? 0.72 : (weatherCode == 1 ? 0.26 : 0.08);
  const double grip = (weatherCode == 2) ? 0.84 : (weatherCode == 1 ? 0.94 : 1.02);
  const double gustScale = (weatherCode == 3) ? 1.55 : (weatherCode == 2 ? 1.18 : 0.75);
  const double gust = 1.0 + 0.34 * std::sin(gustPhase) * gustScale;

  out[0] = airDensity;
  out[1] = grip;
  out[2] = moisture;
  out[3] = baseWindX * gustScale * gust;
  out[4] = baseWindZ * gustScale * (1.0 + 0.28 * std::cos(gustPhase * 0.73));
}

// 43. Direct Free-Kick Wall Count, Lateral Bias & GK Sightline Split
// out: [wallCount, wallCenterX, wallCenterZ, gkOffsetZ]
inline void eval_gk_wall_coord(double fkX, double fkZ, double goalX, double distToGoal,
                               int oppShooters, double fkDanger, double* out) noexcept {
  int cnt = 2;
  if (distToGoal < 20.5) cnt = 5;
  else if (distToGoal < 26.0) cnt = 4;
  else if (distToGoal < 32.0) cnt = 3;
  if (oppShooters > 1 && distToGoal < 28.0) cnt = std::min(5, cnt + 1);
  if (fkDanger > 0.8 && cnt < 5) cnt = std::min(5, cnt + 1);

  const double dx = goalX - fkX;
  const double dz = -fkZ;
  const double d = std::max(1.0, std::hypot(dx, dz));
  const double wallDist = std::min(9.15, d * 0.48);
  const double wallX = fkX + (dx / d) * wallDist;
  const double nearPostZ = (fkZ >= 0.0) ? 3.2 : -3.2;
  const double wallAimZ = nearPostZ * 0.62;
  const double wallZ = fkZ + ((wallAimZ - fkZ) / d) * wallDist;
  const double gkOffsetZ = (fkZ >= 0.0) ? -1.15 : 1.15;

  out[0] = static_cast<double>(cnt);
  out[1] = clamp_val(wallX, -PitchConstants::HL + 2.0, PitchConstants::HL - 2.0);
  out[2] = clamp_val(wallZ, -PitchConstants::BOX_HW, PitchConstants::BOX_HW);
  out[3] = gkOffsetZ;
}

// 44. Throw-In Quick vs Long Target Selector (Offside-Immune Channel)
// mateBuf stride 4: [x, z, oppDist, openSpace]
// out: [bestIdx, longThrowMode, aimX, aimZ]
inline void solve_throw_in_tactics(double tx, double tz, double atkDir,
                                   const double* mateBuf, int mateCount, double throwStat, double* out) noexcept {
  const double tNorm = clamp_val(throwStat / 100.0, 0.4, 0.99);
  const double maxRange = 16.0 + tNorm * 18.0;
  int bestIdx = -1;
  double bestScore = -1e9;
  int longMode = 0;
  double aimX = tx + atkDir * 8.0;
  double aimZ = tz * 0.72;

  for (int i = 0; i < mateCount; ++i) {
    const double mx = mateBuf[i * 4];
    const double mz = mateBuf[i * 4 + 1];
    const double oppD = mateBuf[i * 4 + 2];
    const double space = mateBuf[i * 4 + 3];
    const double d = std::hypot(mx - tx, mz - tz);
    if (d < 3.0 || d > maxRange) continue;

    const double prog = (mx - tx) * atkDir;
    const double boxBonus = ((mx * atkDir) > PitchConstants::HL - 19.0 && std::abs(mz) < 12.0) ? 0.55 * tNorm : 0.0;
    const double score = clamp_val(oppD / 5.5, 0.1, 1.3) * 1.35 + space * 0.8 + prog * 0.045 + boxBonus;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
      longMode = (d > 19.0) ? 1 : 0;
      aimX = clamp_val(mx + atkDir * (longMode ? 1.5 : 0.4), -PitchConstants::HL + 1.5, PitchConstants::HL - 1.5);
      aimZ = clamp_val(mz * 0.92, -PitchConstants::HW + 1.5, PitchConstants::HW - 1.5);
    }
  }
  out[0] = static_cast<double>(bestIdx);
  out[1] = static_cast<double>(longMode);
  out[2] = aimX;
  out[3] = aimZ;
}

// 45. Defensive Box Clearance Safety Channel Solver
// oppBuf stride 2: [x, z]
// out: [clearX, clearZ, loftY, power]
inline void solve_clearance_safety_pro(double px, double pz, double goalX, double atkDir,
                                       const double* oppBuf, int oppCount, double strStat, double* out) noexcept {
  const double sNorm = clamp_val(strStat / 100.0, 0.4, 0.99);
  double bestScore = -1e9;
  double bestX = px + atkDir * 32.0;
  double bestZ = (pz >= 0.0) ? 26.0 : -26.0;

  constexpr int CANDS = 9;
  for (int c = 0; c < CANDS; ++c) {
    const double angOff = -1.10 + (2.20 * c) / (CANDS - 1);
    const double baseAng = (atkDir > 0.0) ? 0.0 : std::numbers::pi_v<double>;
    const double ang = baseAng + angOff;
    const double tx = px + std::cos(ang) * 30.0;
    const double tz = pz + std::sin(ang) * 30.0;

    // Never clear across own penalty box center!
    double score = (tx - px) * atkDir * 0.14 + std::abs(tz) * 0.08;
    if ((tx - px) * (goalX - px) > 0.0 && std::abs(goalX - px) < 22.0) score -= 25.0;
    for (int i = 0; i < oppCount; ++i) {
      const double ox = oppBuf[i * 2] - px;
      const double oz = oppBuf[i * 2 + 1] - pz;
      const double od = std::hypot(ox, oz);
      if (od > 14.0 || od < 0.1) continue;
      const double dot = (ox * std::cos(ang) + oz * std::sin(ang)) / od;
      if (dot > 0.65) score -= (dot - 0.65) * (8.5 / std::max(0.8, od));
    }
    if (score > bestScore) {
      bestScore = score;
      bestX = tx;
      bestZ = tz;
    }
  }
  out[0] = clamp_val(bestX, -PitchConstants::HL + 1.0, PitchConstants::HL - 1.0);
  out[1] = clamp_val(bestZ, -PitchConstants::HW, PitchConstants::HW);
  out[2] = clamp_val(0.32 + sNorm * 0.12, 0.28, 0.46);
  out[3] = clamp_val(0.84 + sNorm * 0.14, 0.78, 1.0);
}

// 46. Defensive Auto-Switch Player Priority Scorer
// out: [switchScore, etaBall]
inline void eval_switch_player_priority(double px, double pz, double pvx, double pvz,
                                        double bx, double bz, double bvx, double bvz,
                                        double goalX, double defStat, bool behindBall, double* out) noexcept {
  const double predBx = bx + bvx * 0.25;
  const double predBz = bz + bvz * 0.25;
  const double dBall = std::hypot(predBx - px, predBz - pz);
  const double sp = std::max(5.2, std::hypot(pvx, pvz) * 0.35 + 6.4);
  const double eta = dBall / sp;

  const double dPlayerGoal = std::hypot(goalX - px, -pz * 0.45);
  const double dBallGoal = std::hypot(goalX - bx, -bz * 0.45);
  const bool goalSide = dPlayerGoal < dBallGoal + 1.5;

  const double defN = clamp_val(defStat / 100.0, 0.4, 0.99);
  double score = 45.0 - dBall * 2.15 - eta * 5.2 + defN * 3.5;
  if (goalSide) score += 6.8;
  if (behindBall) score -= 4.2;

  out[0] = score;
  out[1] = eta;
}

// 47. Live Adaptive Tactical Mentality & Tempo Modulator
// out: [tempoMul, lineMul, pressMul, riskAppetite]
inline void eval_tactical_tempo_shift(double matchTimeNorm, int scoreDiff, int ownRed, int oppRed,
                                      double momentum, double baseTempo, double baseLine, double basePress, double* out) noexcept {
  double urgency = 0.0;
  if (scoreDiff < 0) urgency = clamp_val((matchTimeNorm - 0.35) * 0.7 + std::abs(scoreDiff) * 0.12, 0.05, 0.55);
  else if (scoreDiff > 0) urgency = -clamp_val((matchTimeNorm - 0.55) * 0.65, 0.0, 0.35);

  const double cardBias = static_cast<double>(oppRed - ownRed) * 0.14;
  const double momBias = momentum * 0.10;
  const double shift = urgency + cardBias + momBias;

  out[0] = clamp_val(baseTempo * (1.0 + shift * 0.45), 0.62, 1.48);
  out[1] = clamp_val(baseLine * (1.0 + shift * 0.42), 0.58, 1.44);
  out[2] = clamp_val(basePress * (1.0 + shift * 0.52), 0.55, 1.52);
  out[3] = clamp_val(0.5 + shift * 0.65, 0.15, 0.98);
}

// 48. Injury / Stoppage Time Accumulation & Late GK-Up Corner Urgency
// out: [addedSec, urgencyMul, gkGoUp, directLongBall]
inline void solve_injury_time_urgency(double elapsedSec, double halfLenSec, double stoppageAccumSec,
                                      int scoreDiffAbs, bool trailingAtkCorner, double momentumAbs, double* out) noexcept {
  const double added = clamp_val(stoppageAccumSec + (halfLenSec > 180.0 ? 8.0 : 4.0), 3.0, 45.0);
  const double rem = (halfLenSec + added) - elapsedSec;
  const double lateFrac = clamp_val(1.0 - rem / std::max(20.0, halfLenSec * 0.25), 0.0, 1.0);
  const double urgency = clamp_val(1.0 + lateFrac * (scoreDiffAbs <= 1 ? 0.55 : 0.20) + momentumAbs * 0.15, 1.0, 1.75);
  const bool gkUp = trailingAtkCorner && rem < 26.0 && scoreDiffAbs == 1;
  const bool longBall = lateFrac > 0.72 && scoreDiffAbs <= 1;

  out[0] = added;
  out[1] = urgency;
  out[2] = gkUp ? 1.0 : 0.0;
  out[3] = longBall ? 1.0 : 0.0;
}

// 49. Goal-Net Ripples Energy & Progressive Mesh Damping
// out: [rippleEnergy, dampVx, dampVy, dampVz]
inline void eval_net_ripples_impulse(double bx, double by, double bz,
                                     double bvx, double bvy, double bvz,
                                     double goalX, double netDepth, double* out) noexcept {
  const double sp = std::hypot(bvx, std::hypot(bvy, bvz));
  const double pen = clamp_val((std::abs(bx) - std::abs(goalX)) / std::max(0.5, netDepth), 0.0, 1.0);
  const double cornerBias = clamp_val(std::abs(bz) / PitchConstants::GOAL_HW, 0.0, 1.0) * clamp_val(by / PitchConstants::GOAL_H, 0.0, 1.0);
  const double ripple = clamp_val((sp / 24.0) * (0.45 + pen * 0.55 + cornerBias * 0.25), 0.0, 1.45);
  const double damp = clamp_val(0.32 - pen * 0.18, 0.08, 0.36);

  out[0] = ripple;
  out[1] = bvx * damp;
  out[2] = bvy * (damp * 1.15);
  out[3] = bvz * damp;
}

// 50. Ground-to-Air Bounce Spin Slip & Angular Momentum Exchange
// out: [nvx, nvy, nvz, nwx, nwy, nwz]
inline void solve_ball_spin_recovery(double vx, double vy, double vz,
                                     double wx, double wy, double wz,
                                     double turfWear, double moisture, double eRest, double* out) noexcept {
  const double mu = clamp_val(BallConstants::KINETIC_MU * (1.0 - moisture * 0.32 + turfWear * 0.14), 0.10, 0.42);
  const double impN = (1.0 + clamp_val(eRest, 0.3, 0.78)) * std::max(0.0, -vy);
  const double slipVx = vx - wz * BallConstants::R;
  const double slipVz = vz + wx * BallConstants::R;
  const double slipSp = std::hypot(slipVx, slipVz);

  double jx = 0.0, jz = 0.0;
  if (slipSp > 1e-4) {
    const double maxJ = mu * impN;
    const double reqJ = slipSp / 3.5;
    const double jMag = std::min(maxJ, reqJ);
    jx = -(slipVx / slipSp) * jMag;
    jz = -(slipVz / slipSp) * jMag;
  }
  const double nvx = vx + jx;
  const double nvz = vz + jz;
  const double nvy = std::max(0.0, -vy * clamp_val(eRest, 0.35, 0.76));

  // Spin exchange factor = 5 / (2 * R) * j for hollow spherical shell
  const double spinGain = 2.5 / BallConstants::R;
  const double nwx = wx + jz * spinGain * 0.35;
  const double nwz = wz - jx * spinGain * 0.35;
  const double nwy = wy * (0.94 - moisture * 0.04);

  out[0] = nvx; out[1] = nvy; out[2] = nvz;
  out[3] = nwx; out[4] = nwy; out[5] = nwz;
}

// ---------------------------------------------------------------------------
// 51-56. Full-Body Biomechanical Kinematics & 32-DOF Analytical IK (C++20)
// out32 layout:
//  0:thL, 1:thR, 2:knL, 3:knR, 4:hipLz, 5:hipRz, 6:hipYawL, 7:hipYawR,
//  8:footL, 9:footR, 10:footRollL, 11:footRollR,
//  12:shLx, 13:shRx, 14:shLz, 15:shRz, 16:shLy, 17:shRy,
//  18:elL, 19:elR, 20:elRollL, 21:elRollR,
//  22:wristL, 23:wristR, 24:wristRollL, 25:wristRollR,
//  26:lean, 27:torsoYaw, 28:roll, 29:head, 30:headYaw, 31:headRoll
// extra4 layout: [yOff, pitch, hipOff, groundFlag]
// ---------------------------------------------------------------------------
[[nodiscard]] constexpr double smoothstep_kin(double e0, double e1, double x) noexcept {
  const double span = e1 - e0;
  const double t = span > 1e-9 ? clamp_val((x - e0) / span, 0.0, 1.0) : (x >= e1 ? 1.0 : 0.0);
  return t * t * (3.0 - 2.0 * t);
}

inline void reset_pose32(double* out32, double* extra4) noexcept {
  for (int i = 0; i < 32; ++i) out32[i] = 0.0;
  out32[2] = 0.14; out32[3] = 0.14;   // natural relaxed knee bend
  out32[14] = 0.09; out32[15] = 0.09; // natural shoulder clearance
  out32[18] = 0.24; out32[19] = 0.24; // natural elbow relax
  extra4[0] = 0.0; extra4[1] = 0.0; extra4[2] = 0.0; extra4[3] = 1.0;
}

// 51. Locomotion Biomechanical Gait (Walk / Jog / Sprint / Backpedal / Strafe / Cut / Dribble)
inline void solve_locomotion_gait_pro(double speed, double phase, double fwdDot, double latDot,
                                      double turnRate, double accel, double cutForce,
                                      double ballYaw, double ballPitch, double ballDist,
                                      double timeSec, double seed, bool dribble, bool agile,
                                      bool knockOn, bool useDir, bool tired, double* out32, double* extra4) noexcept {
  reset_pose32(out32, extra4);

  const double wMove = smoothstep_kin(0.12, 1.05, speed);
  const double wJog = smoothstep_kin(2.00, 4.45, speed);
  const double wRun = smoothstep_kin(4.90, 7.65, speed);
  const double burstW = smoothstep_kin(2.6, 7.0, accel) * smoothstep_kin(0.6, 5.2, speed);
  const double brakeW = smoothstep_kin(-3.0, -9.2, accel) * smoothstep_kin(1.2, 5.4, speed);
  const double spNorm = clamp_val(speed / 7.5, 0.0, 1.0);

  const double backW = useDir ? smoothstep_kin(-0.14, -0.64, fwdDot) * wMove : 0.0;
  const double strafeW = useDir ? smoothstep_kin(0.32, 0.78, std::abs(latDot)) * (1.0 - smoothstep_kin(0.50, 0.85, std::abs(fwdDot))) * wMove : 0.0;

  const double legSpan = lerp_val(lerp_val(0.48, 0.78, wJog), 1.06, wRun) * (1.0 + 0.08 * burstW) * (1.0 - 0.50 * strafeW) * (1.0 - 0.24 * backW) * (1.0 - 0.18 * brakeW);
  const double kneeFlex = lerp_val(lerp_val(0.50, 0.96, wJog), 1.46, wRun) * (1.0 + 0.08 * burstW) * (1.0 - 0.34 * strafeW);
  const double armSpan = lerp_val(lerp_val(0.36, 0.68, wJog), 1.02, wRun) * (1.0 + 0.14 * burstW) * (1.0 - 0.42 * strafeW) * (1.0 - 0.28 * backW);
  const double elBase = lerp_val(0.26, lerp_val(lerp_val(0.66, 1.16, wJog), 1.54, wRun), wMove) + 0.16 * burstW - 0.20 * brakeW;
  const double armElSwing = 0.28 * wMove * (0.45 + 0.55 * wRun);

  const double s = std::sin(phase);
  const double c = std::cos(phase);
  const double sDir = s * (1.0 - 1.76 * backW);
  const double cDir = c * (1.0 - 1.56 * backW);

  // Smooth C1/C2 leg phase envelopes (eliminating sharp half-wave kinks)
  const double swingL = 0.5 * (cDir + std::sqrt(cDir * cDir + 0.04));
  const double swingR = 0.5 * (-cDir + std::sqrt(cDir * cDir + 0.04));
  const double stanceL = 0.5 * (sDir + std::sqrt(sDir * sDir + 0.05)) * std::max(0.0, -cDir * 0.5 + 0.5);
  const double stanceR = 0.5 * (-sDir + std::sqrt(sDir * sDir + 0.05)) * std::max(0.0, cDir * 0.5 + 0.5);
  const double toeOffL = std::max(0.0, -sDir) * std::max(0.0, -cDir);
  const double toeOffR = std::max(0.0, sDir) * std::max(0.0, cDir);

  // Asymmetric hip drive (greater forward drive than rear extension at sprint)
  const double fwdBiasL = sDir > 0.0 ? sDir * (1.0 + 0.12 * wRun) : sDir * (1.0 - 0.08 * wRun);
  const double fwdBiasR = -sDir > 0.0 ? -sDir * (1.0 + 0.12 * wRun) : -sDir * (1.0 - 0.08 * wRun);

  double thL = fwdBiasL * legSpan * wMove;
  double thR = fwdBiasR * legSpan * wMove;
  const double stanceYield = (0.14 * wJog + 0.17 * wRun) * (1.0 - backW * 0.5);
  double knL = 0.09 + (kneeFlex * swingL + stanceYield * stanceL + 0.16 * backW * std::max(0.0, -sDir) + 0.26 * strafeW) * wMove + 0.06 * (1.0 - wMove) + 0.24 * brakeW;
  double knR = 0.09 + (kneeFlex * swingR + stanceYield * stanceR + 0.16 * backW * std::max(0.0, sDir) + 0.26 * strafeW) * wMove + 0.06 * (1.0 - wMove) + 0.24 * brakeW;

  // Natural pelvic weight-shift & counter-rotation in walk/jog/sprint
  const double pelvicDrop = (0.045 * (1.0 - wRun * 0.45) + 0.025 * wJog) * wMove * (1.0 - strafeW);
  double hipLz = pelvicDrop * std::max(0.0, sDir);
  double hipRz = pelvicDrop * std::max(0.0, -sDir);
  double hipYawL = -0.04 * (1.0 - wMove) - sDir * (0.055 + 0.045 * wRun) * wMove;
  double hipYawR = -0.04 * (1.0 - wMove) + sDir * (0.055 + 0.045 * wRun) * wMove;
  if (strafeW > 0.01) {
    const double shuf = 0.5 + 0.5 * s;
    hipLz += strafeW * (0.08 + 0.24 * shuf);
    hipRz += strafeW * (0.08 + 0.24 * (1.0 - shuf));
    hipYawL -= strafeW * 0.14 * shuf;
    hipYawR -= strafeW * 0.14 * (1.0 - shuf);
  }

  // Heel strike dorsiflexion (+), toe-off plantarflexion push (-), and natural ankle inversion sway
  double footL = (swingL * 0.24 - toeOffL * (0.28 + 0.18 * wRun) - 0.09 * wRun + 0.18 * brakeW) * wMove;
  double footR = (swingR * 0.24 - toeOffR * (0.28 + 0.18 * wRun) - 0.09 * wRun + 0.18 * brakeW) * wMove;
  double footRollL = (-0.05 * sDir + 0.04 * swingL) * wMove;
  double footRollR = (0.05 * sDir + 0.04 * swingR) * wMove;

  // Arms: humeral forward pump, inward cross-body yaw, phase-lagged elbow whip, forearm pronation, wrist lag
  double shLx = -sDir * armSpan * wMove;
  double shRx = sDir * armSpan * wMove;
  double shLz = 0.10 + 0.07 * wRun + 0.03 * std::abs(sDir) * wMove + 0.15 * strafeW + 0.25 * brakeW;
  double shRz = 0.10 + 0.07 * wRun + 0.03 * std::abs(sDir) * wMove + 0.15 * strafeW + 0.25 * brakeW;
  double shLy = clamp_val(-sDir * 0.22 * wRun - sDir * 0.09 * wJog, -0.36, 0.36) * wMove;
  double shRy = clamp_val(sDir * 0.22 * wRun + sDir * 0.09 * wJog, -0.36, 0.36) * wMove;
  double elL = elBase - (sDir * 0.88 - cDir * 0.22) * armElSwing;
  double elR = elBase + (sDir * 0.88 - cDir * 0.22) * armElSwing;
  double elRollL = (0.18 + 0.22 * wRun) * wMove - sDir * 0.14 * wRun;
  double elRollR = (0.18 + 0.22 * wRun) * wMove + sDir * 0.14 * wRun;
  double wristL = (-0.07 + (sDir * 0.72 + cDir * 0.35) * (0.11 + 0.12 * wRun) - 0.16 * brakeW) * wMove;
  double wristR = (-0.07 - (sDir * 0.72 + cDir * 0.35) * (0.11 + 0.12 * wRun) - 0.16 * brakeW) * wMove;
  double wristRollL = (0.06 * cDir) * wMove + 0.14 * brakeW + 0.06 * strafeW;
  double wristRollR = (-0.06 * cDir) * wMove + 0.14 * brakeW + 0.06 * strafeW;

  const double accelLean = (clamp_val(accel * 0.015, -0.10, 0.12) * wMove) + 0.13 * burstW - 0.14 * brakeW;
  double lean = lerp_val(0.035, lerp_val(0.09, 0.26, wRun), wMove) * (1.0 - 0.55 * backW) + accelLean;
  double roll = 0.0, torsoYaw = 0.0, head = 0.0, headYaw = 0.0, headRoll = 0.0;

  if (wMove > 0.01) {
    torsoYaw = sDir * lerp_val(0.05, lerp_val(0.13, 0.24, wRun), wMove) * wMove * (1.0 - 0.5 * strafeW);
    roll = s * lerp_val(0.024, 0.048, wRun) * wMove + latDot * 0.09 * strafeW;
    head -= 0.036 * wRun - 0.042 * backW + 0.04 * burstW;
    headRoll = -roll * 0.45; // vestibular horizon stabilization
  }

  // Smooth C-infinity step wave (1 smooth cycle per footstep, zero V-cusp jitter)
  const double stepWave = 0.5 * (1.0 - std::cos(phase * 2.0));
  const double bounceAmp = lerp_val(0.008, lerp_val(0.018, 0.034, wRun), wJog);
  double yOff = stepWave * bounceAmp * wMove - 0.03 * strafeW - 0.045 * brakeW;
  lean += std::sin(phase * 2.0) * lerp_val(0.006, 0.016, wRun) * wMove;
  head -= stepWave * 0.016 * wRun;

  // Natural idle weight-shift, asymmetric stance & subtle breathing micro-motion
  const double idleW = 1.0 - wMove;
  const double br = std::sin(timeSec * 1.75 + seed * 1.3);
  const double wShift = std::sin(timeSec * 0.68 + seed * 1.9);
  if (idleW > 0.01) {
    const double shiftL = std::max(0.0, wShift);
    const double shiftR = std::max(0.0, -wShift);
    hipLz += shiftL * 0.055 * idleW;
    hipRz += shiftR * 0.055 * idleW;
    knL += shiftR * 0.11 * idleW;
    knR += shiftL * 0.11 * idleW;
    thL -= shiftR * 0.04 * idleW;
    thR -= shiftL * 0.04 * idleW;
    roll += wShift * 0.035 * idleW;
    torsoYaw += std::sin(timeSec * 0.85 + seed * 1.1) * 0.045 * idleW;
    shLx += (br * 0.032 + wShift * 0.025) * idleW;
    shRx -= (br * 0.032 - wShift * 0.025) * idleW;
    elL += (0.04 + br * 0.03) * idleW;
    elR += (0.04 - br * 0.03) * idleW;
    wristL += br * 0.025 * idleW;
    wristR -= br * 0.025 * idleW;
    lean += br * 0.010 * idleW;
  }

  const double scanWeight = 1.0 - wJog;
  const double ambientScan = std::sin(timeSec * 0.92 + seed * 1.7) * 0.14 * scanWeight;
  const double trackW = !dribble ? clamp_val(1.12 - ballDist / 36.0, 0.22, 0.92) : 0.0;
  const double targetHeadYaw = clamp_val(ballYaw, -0.68, 0.68) * trackW;
  headYaw = lerp_val(ambientScan, targetHeadYaw, trackW > 0.35 ? 0.78 : 0.40);
  head += clamp_val(-ballPitch * 0.28, -0.18, 0.16) * trackW * (1.0 - wRun * 0.65);

  // Banking & 180-deg deceleration cut articulation (hip yaw + ankle inversion + balancing wrist flare)
  const double bankSignal = clamp_val((turnRate * std::min(speed, 7.5)) / 17.5, -1.0, 1.0) * smoothstep_kin(1.9, 5.0, speed);
  roll += bankSignal * 0.25;
  headRoll -= bankSignal * 0.14;
  lean += std::abs(bankSignal) * 0.07;
  yOff -= std::abs(bankSignal) * 0.028 + cutForce * 0.036;
  shLz += std::abs(bankSignal) * 0.20 + cutForce * 0.15;
  shRz += std::abs(bankSignal) * 0.20 + cutForce * 0.15;
  footRollL += bankSignal * 0.24;
  footRollR += bankSignal * 0.24;
  wristRollL += std::abs(bankSignal) * 0.18;
  wristRollR += std::abs(bankSignal) * 0.18;

  if (cutForce > 0.18) {
    const double cf = smoothstep_kin(0.18, 0.95, cutForce);
    torsoYaw -= clamp_val(latDot, -1.0, 1.0) * 0.26 * cf;
    knL += 0.20 * cf;
    knR += 0.20 * cf;
    hipLz += 0.10 * cf;
    hipRz += 0.10 * cf;
    hipYawL -= clamp_val(latDot, -1.0, 1.0) * 0.22 * cf;
    hipYawR -= clamp_val(latDot, -1.0, 1.0) * 0.22 * cf;
    footRollL += clamp_val(latDot, -1.0, 1.0) * 0.22 * cf;
    footRollR += clamp_val(latDot, -1.0, 1.0) * 0.22 * cf;
    wristL -= 0.18 * cf;
    wristR -= 0.18 * cf;
  }

  // Dribbling close control / Agile finesse / Explosive Knock-On
  if (dribble) {
    const double dribBlend = std::min(1.0, speed / 0.9);
    const double tapR = std::max(0.0, s);
    const double tapL = std::max(0.0, -s);
    const double closeCtrl = 1.0 - smoothstep_kin(4.2, 7.8, speed) * 0.45;
    yOff -= 0.026 * dribBlend;
    hipLz += 0.07 * dribBlend;
    hipRz += 0.07 * dribBlend;
    hipYawR -= 0.18 * tapR * dribBlend;
    hipYawL += 0.18 * tapL * dribBlend;
    footRollR += 0.18 * tapR * dribBlend;
    footRollL -= 0.18 * tapL * dribBlend;
    const double strideScale = 1.0 - 0.16 * closeCtrl * dribBlend;
    thL *= strideScale; thR *= strideScale;
    knL += (0.24 * closeCtrl + 0.14 * tapL) * dribBlend;
    knR += (0.24 * closeCtrl + 0.14 * tapR) * dribBlend;
    footR += (-0.28 * tapR + 0.14 * tapL) * dribBlend;
    footL += (-0.26 * tapL + 0.14 * tapR) * dribBlend;
    lean += (0.12 + 0.07 * spNorm) * dribBlend;
    roll += s * (0.055 * closeCtrl + 0.025) * dribBlend;
    torsoYaw += s * 0.095 * dribBlend;
    const double scan = std::sin(timeSec * 2.6 + seed * 0.7);
    head += (0.14 - std::max(0.0, scan) * 0.08) * dribBlend;
    headYaw += scan * 0.14 * dribBlend;
    shLx *= 0.72; shRx *= 0.72;
    shLz += (0.26 + 0.10 * spNorm) * dribBlend;
    shRz += (0.26 + 0.10 * spNorm) * dribBlend;
    elL += 0.32 * dribBlend; elR += 0.32 * dribBlend;
    wristL -= 0.14 * dribBlend; wristR -= 0.14 * dribBlend;
  }

  if (agile && dribble) {
    const double sway = std::sin(timeSec * 14.5);
    yOff -= 0.05;
    hipLz += 0.16; hipRz += 0.16;
    thL *= 0.70; thR *= 0.70;
    knL += 0.38; knR += 0.38;
    lean += 0.18;
    roll += sway * 0.095;
    headRoll -= sway * 0.06;
    torsoYaw += std::cos(timeSec * 14.5) * 0.14;
    shLz += 0.40; shRz += 0.40;
    elL += 0.46; elR += 0.46;
    wristRollL += 0.22; wristRollR += 0.22;
  }

  if (knockOn) {
    lean += 0.17;
    thL *= 1.14; thR *= 1.14;
    knL += 0.19 * swingL; knR += 0.19 * swingR;
    shLx *= 1.24; shRx *= 1.24;
    head -= 0.06;
    wristL += 0.12; wristR += 0.12;
  }

  // Fatigue & Panting posture
  if (tired) {
    const double restT = 1.0 - smoothstep_kin(0.35, 1.4, speed);
    const double pant = std::sin(timeSec * 4.4 + seed);
    if (restT > 0.01) {
      lean = lerp_val(lean, 0.42 + pant * 0.035, restT);
      head = lerp_val(head, -0.18 + pant * 0.02, restT);
      shLx = lerp_val(shLx, 0.54, restT); shRx = lerp_val(shRx, 0.54, restT);
      shLz = lerp_val(shLz, 0.28, restT); shRz = lerp_val(shRz, 0.28, restT);
      elL = lerp_val(elL, 1.18, restT); elR = lerp_val(elR, 1.18, restT);
      wristL = lerp_val(wristL, 0.36, restT); wristR = lerp_val(wristR, 0.36, restT);
      thL = lerp_val(thL, 0.14, restT); thR = lerp_val(thR, 0.08, restT);
      knL = lerp_val(knL, 0.30, restT); knR = lerp_val(knR, 0.24, restT);
    }
    const double jogT = 1.0 - restT;
    if (jogT > 0.01) {
      lean += 0.15 * jogT;
      head += 0.11 * jogT;
      roll += s * 0.055 * jogT;
      thL *= 1.0 - 0.15 * jogT;
    }
  }

  out32[0] = thL; out32[1] = thR; out32[2] = knL; out32[3] = knR;
  out32[4] = hipLz; out32[5] = hipRz; out32[6] = hipYawL; out32[7] = hipYawR;
  out32[8] = footL; out32[9] = footR; out32[10] = footRollL; out32[11] = footRollR;
  out32[12] = shLx; out32[13] = shRx; out32[14] = shLz; out32[15] = shRz;
  out32[16] = shLy; out32[17] = shRy;
  out32[18] = elL; out32[19] = elR; out32[20] = elRollL; out32[21] = elRollR;
  out32[22] = wristL; out32[23] = wristR; out32[24] = wristRollL; out32[25] = wristRollR;
  out32[26] = lean; out32[27] = torsoYaw; out32[28] = roll;
  out32[29] = head; out32[30] = headYaw; out32[31] = headRoll;
  extra4[0] = yOff; extra4[1] = 0.0; extra4[2] = 0.0; extra4[3] = 1.0;
}

// 52. Jump & Aerial Biomechanics (Continuous Takeoff Extension -> Mid-Air Arch/Drive -> Cushioned Landing Reach)
inline void solve_jump_airborne_pro(double prog, int aux, int holds, double facingSign,
                                    double* out32, double* extra4) noexcept {
  reset_pose32(out32, extra4);
  const double p = clamp_val(prog, 0.0, 1.0);
  const double pi = std::numbers::pi_v<double>;
  // Continuous smooth envelopes (no hard if/else branch switch)
  const double takeOff = (1.0 - smoothstep_kin(0.0, 0.22, p));
  const double pushOff = std::sin(clamp_val(p / 0.24, 0.0, 1.0) * pi);
  const double landPrep = smoothstep_kin(0.74, 1.0, p);
  const double cr = std::max(takeOff, landPrep);
  const double up = std::sin(clamp_val((p - 0.06) / 0.88, 0.0, 1.0) * pi);
  const double air = smoothstep_kin(0.06, 0.30, p) * (1.0 - smoothstep_kin(0.72, 0.96, p));
  double groundFlag = (p < 0.06 || p > 0.92) ? 1.0 : 0.0;

  double thL = 0.0, thR = 0.0, knL = 0.14, knR = 0.14, hipLz = 0.0, hipRz = 0.0;
  double hipYawL = 0.0, hipYawR = 0.0, footL = 0.0, footR = 0.0, footRollL = 0.0, footRollR = 0.0;
  double shLx = 0.0, shRx = 0.0, shLz = 0.12, shRz = 0.12, shLy = 0.0, shRy = 0.0;
  double elL = 0.42, elR = 0.42, elRollL = 0.0, elRollR = 0.0;
  double wristL = 0.0, wristR = 0.0, wristRollL = 0.0, wristRollR = 0.0;
  double lean = 0.0, pitch = 0.0, roll = 0.0, torsoYaw = 0.0;
  double head = 0.0, headYaw = 0.0, headRoll = 0.0, yOff = 0.0, hipOff = 0.0;

  if (aux == 1) {
    // GK High Diamond Catch Jump
    yOff = -takeOff * 0.08 - landPrep * 0.10;
    lean = 0.20 * cr + 0.06 * air;
    shLx = lerp_val(0.45, holds == 1 ? 2.48 : 2.94, air) + landPrep * 0.25;
    shRx = lerp_val(0.45, holds == 1 ? 2.42 : 2.88, air) + landPrep * 0.25;
    shLz = lerp_val(0.32, holds == 1 ? 0.14 : 0.22, air);
    shRz = lerp_val(0.32, holds == 1 ? 0.14 : 0.22, air);
    shLy = 0.25 * air; shRy = 0.25 * air;
    elL = lerp_val(0.86, holds == 1 ? 0.42 : 0.22, air);
    elR = lerp_val(0.86, holds == 1 ? 0.48 : 0.26, air);
    elRollL = -0.35 * air; elRollR = -0.35 * air;
    wristL = -0.28 * air; wristR = -0.28 * air;
    wristRollL = -0.18 * air; wristRollR = -0.18 * air;
    thL = 0.34 * cr + 0.42 * up; knL = 0.72 * cr + 0.86 * up + 0.12;
    thR = 0.34 * cr - 0.10 * up; knR = 0.72 * cr + 0.42 * up + 0.12;
    footL = -0.26 * up - 0.12 * pushOff; footR = -0.22 * up - 0.12 * pushOff;
    head = -0.24 * air;
  } else if (aux == 4) {
    // GK Flying Fist Punch Clearance
    const double punch = smoothstep_kin(0.24, 0.56, p) * (1.0 - smoothstep_kin(0.76, 1.0, p));
    yOff = -takeOff * 0.08 - landPrep * 0.10;
    lean = 0.16 * air + 0.20 * cr;
    torsoYaw = -0.24 * air + 0.48 * punch;
    shRx = lerp_val(0.55, 3.06, air * (0.65 + 0.35 * punch)); shRz = lerp_val(0.34, 0.16, air);
    elR = lerp_val(0.75, 0.12, air);
    shRy = 0.38 * punch; elRollR = 0.48 * punch; wristR = 0.06;
    shLx = lerp_val(0.55, 1.32, air); shLz = 0.62 * air + 0.18; elL = 1.18 * air + 0.45; wristL = 0.18 * air;
    thL = 0.94 * air + 0.30 * cr; knL = 1.46 * air + 0.65 * cr + 0.10;
    thR = -0.18 * air + 0.30 * cr; knR = 0.44 * air + 0.65 * cr + 0.10;
    footL = -0.32 * air; footR = -0.24 * air;
    head = -0.26 * air; headRoll = -0.10 * facingSign * punch;
  } else if (aux == 5) {
    // Dynamic Hurdle Jump over Slide Tackle
    groundFlag = (p < 0.06 || p > 0.92) ? 1.0 : 0.0;
    yOff = 0.22 * up - landPrep * 0.08;
    lean = 0.28 * up + 0.14 * landPrep;
    thL = 1.06 * up + 0.22 * landPrep; knL = 1.54 * up + 0.36 * landPrep + 0.14; hipLz = 0.14 * up;
    thR = 0.92 * up + 0.22 * landPrep; knR = 1.46 * up + 0.36 * landPrep + 0.14; hipRz = 0.14 * up;
    footL = 0.24 * up - 0.12 * landPrep; footR = 0.22 * up - 0.12 * landPrep;
    shLx = 0.78 * up + 0.25 * landPrep; shRx = -0.45 * up + 0.25 * landPrep;
    shLz = 0.78 * up + 0.18; shRz = 0.78 * up + 0.18;
    elL = 0.62; elR = 0.72;
    wristL = -0.24 * up; wristR = -0.24 * up;
    wristRollL = 0.24 * up; wristRollR = 0.24 * up;
    head = 0.16 * up;
  } else if (aux == 2) {
    // Diving Header ("Plancha")
    groundFlag = 0.0;
    const double whip = smoothstep_kin(0.30, 0.56, p) * (1.0 - smoothstep_kin(0.68, 0.92, p));
    pitch = 1.14 * up;
    hipOff = -0.18 * up;
    lean = 0.18 * up + 0.14 * whip;
    shLx = -0.64 * up + 0.45 * landPrep; shRx = -0.64 * up + 0.45 * landPrep;
    shLz = 0.52; shRz = 0.52;
    shLy = -0.22 * up; shRy = -0.22 * up;
    elL = 0.36 + 0.45 * landPrep; elR = 0.36 + 0.45 * landPrep;
    elRollL = 0.32 * air; elRollR = 0.32 * air;
    wristL = 0.24 * up; wristR = 0.24 * up;
    thL = -0.26 * up + 0.35 * landPrep; thR = -0.18 * up + 0.35 * landPrep;
    knL = 0.86 * up + 0.55 * landPrep; knR = 0.72 * up + 0.55 * landPrep;
    footL = -0.28 * up; footR = -0.28 * up;
    head = lerp_val(-0.40, 0.36, whip) * air;
  } else if (aux == 3) {
    // Contested Aerial Box-Out Jump (continuous takeoff & cushioned landing)
    yOff = -takeOff * 0.07 - landPrep * 0.10;
    thL = 0.74 * up + 0.32 * cr; knL = 1.18 * up + 0.62 * cr + 0.12;
    thR = 0.54 * up + 0.32 * cr; knR = 0.98 * up + 0.62 * cr + 0.12;
    footL = -0.22 * up - 0.14 * landPrep; footR = -0.22 * up - 0.14 * landPrep;
    shLx = 0.58 * air - 0.28 * takeOff + 0.32 * landPrep;
    shRx = 0.58 * air - 0.28 * takeOff + 0.32 * landPrep;
    shLz = 0.84 * up + 0.24; shRz = 0.84 * up + 0.24;
    elL = 0.72 + 0.20 * landPrep; elR = 0.72 + 0.20 * landPrep;
    elRollL = 0.24 * air; elRollR = 0.24 * air;
    wristL = 0.16 * air - 0.18 * landPrep; wristR = 0.16 * air - 0.18 * landPrep;
    lean = 0.22 * up + 0.24 * cr;
    head = -0.14 * air;
  } else {
    // Standard High Header Jump: Smooth Countermovement -> Split-Leg Takeoff -> Arch & Neck Snap -> Cushioned Landing Reach
    const double arch = smoothstep_kin(0.14, 0.42, p) * (1.0 - smoothstep_kin(0.40, 0.60, p));
    const double whip = smoothstep_kin(0.38, 0.62, p) * (1.0 - smoothstep_kin(0.68, 0.92, p));
    const double split = smoothstep_kin(0.08, 0.36, p) * (1.0 - smoothstep_kin(0.66, 0.92, p));
    yOff = -takeOff * 0.08 - landPrep * 0.11;

    // Arms sweep back at takeoff -> rise explosively to drive upward -> pull softly through header -> widen for landing
    shLx = -0.48 * takeOff + 1.24 * air - 0.26 * whip + 0.36 * landPrep;
    shRx = -0.48 * takeOff + 1.16 * air - 0.26 * whip + 0.36 * landPrep;
    shLz = 0.24 * takeOff + 0.68 * air + 0.44 * landPrep;
    shRz = 0.24 * takeOff + 0.68 * air + 0.44 * landPrep;
    shLy = 0.24 * arch - 0.18 * whip; shRy = 0.24 * arch - 0.18 * whip;
    elL = 0.46 * takeOff + 0.84 * air + 0.22 * whip + 0.72 * landPrep;
    elR = 0.46 * takeOff + 0.84 * air + 0.22 * whip + 0.72 * landPrep;
    wristL = 0.22 * takeOff + 0.22 * whip - 0.16 * arch - 0.22 * landPrep;
    wristR = 0.22 * takeOff + 0.22 * whip - 0.16 * arch - 0.22 * landPrep;
    wristRollL = 0.14 * up; wristRollR = 0.14 * up;

    head = -0.10 * takeOff - 0.34 * arch + 0.52 * whip - 0.12 * (air * (1.0 - arch - whip));
    lean = 0.24 * takeOff - 0.14 * arch + 0.24 * whip + 0.08 * up + 0.24 * landPrep;
    roll = 0.07 * split * facingSign;
    headRoll = -roll * 0.5;

    // Asymmetric knee drive at takeoff transitioning into symmetric cushioned landing reach
    thL = 0.34 * takeOff + 0.56 * split + 0.34 * landPrep;
    knL = 0.66 * takeOff + 0.98 * split + 0.72 * landPrep + 0.12;
    thR = 0.28 * takeOff - 0.16 * split + 0.34 * landPrep;
    knR = 0.62 * takeOff + 0.56 * split + 0.72 * landPrep + 0.12;
    footL = -0.26 * pushOff - 0.22 * air - 0.14 * landPrep;
    footR = -0.26 * pushOff - 0.18 * air - 0.14 * landPrep;
  }

  out32[0] = thL; out32[1] = thR; out32[2] = knL; out32[3] = knR;
  out32[4] = hipLz; out32[5] = hipRz; out32[6] = hipYawL; out32[7] = hipYawR;
  out32[8] = footL; out32[9] = footR; out32[10] = footRollL; out32[11] = footRollR;
  out32[12] = shLx; out32[13] = shRx; out32[14] = shLz; out32[15] = shRz;
  out32[16] = shLy; out32[17] = shRy;
  out32[18] = elL; out32[19] = elR; out32[20] = elRollL; out32[21] = elRollR;
  out32[22] = wristL; out32[23] = wristR; out32[24] = wristRollL; out32[25] = wristRollR;
  out32[26] = lean; out32[27] = torsoYaw; out32[28] = roll;
  out32[29] = head; out32[30] = headYaw; out32[31] = headRoll;
  extra4[0] = yOff; extra4[1] = pitch; extra4[2] = hipOff; extra4[3] = groundFlag;
}

// 53. Shooting & Acrobatic Volley Biomechanics (Power / Finesse / Trivela / Overhead / Scissor / Scorpion)
inline void solve_kick_biomechanics_pro(double prog, int aux, int varCode, double facingSign,
                                        double* out32, double* extra4) noexcept {
  reset_pose32(out32, extra4);
  const double p = clamp_val(prog, 0.0, 1.0);
  const double pi = std::numbers::pi_v<double>;

  double thL = 0.0, thR = 0.0, knL = 0.14, knR = 0.14, hipLz = 0.0, hipRz = 0.0;
  double hipYawL = 0.0, hipYawR = 0.0, footL = 0.0, footR = 0.0, footRollL = 0.0, footRollR = 0.0;
  double shLx = 0.0, shRx = 0.0, shLz = 0.14, shRz = 0.14, shLy = 0.0, shRy = 0.0;
  double elL = 0.45, elR = 0.45, elRollL = 0.0, elRollR = 0.0;
  double wristL = 0.0, wristR = 0.0, wristRollL = 0.0, wristRollR = 0.0;
  double lean = 0.0, pitch = 0.0, roll = 0.0, torsoYaw = 0.0;
  double head = 0.0, headYaw = 0.0, headRoll = 0.0, yOff = 0.0, hipOff = 0.0;
  double groundFlag = 1.0;

  if (aux == -2 && varCode == 1) {
    // Scorpion Kick
    const double air = std::sin(p * pi);
    const double wKick = smoothstep_kin(0.22, 0.56, p) * (1.0 - smoothstep_kin(0.68, 1.0, p));
    groundFlag = 0.0;
    yOff = 0.34 * air;
    pitch = 1.04 * air;
    lean = 0.42 * air;
    head = -0.52 * air;
    thL = -0.34 * air; knL = 1.12 * air + 0.12;
    thR = -1.16 * wKick - 0.14 * air;
    knR = 1.68 * wKick + 0.34 * air;
    footR = 0.54 * air;
    shLx = 1.14 * air; shRx = 1.14 * air; shLz = 0.90 * air + 0.12; shRz = 0.90 * air + 0.12;
    elL = 0.42; elR = 0.42;
    wristL = 0.30 * air; wristR = 0.30 * air;
    wristRollL = 0.24 * air; wristRollR = 0.24 * air;
  } else if (aux == 4 && varCode == 1) {
    // Full Overhead Inverted Bicycle Kick
    const double air = std::sin(p * pi);
    const double wUp = smoothstep_kin(0.0, 0.30, p);
    const double wKick = smoothstep_kin(0.26, 0.58, p);
    const double rec = 1.0 - smoothstep_kin(0.70, 1.0, p);
    groundFlag = 0.0;
    yOff = 0.54 * air;
    pitch = -1.64 * air;
    roll = -0.22 * air;
    torsoYaw = (-0.24 + p * 0.78) * air;
    head = 0.34 * air;
    thL = lerp_val(1.14 * wUp, -0.34 * air, wKick); knL = 0.40 * air + 0.10;
    thR = lerp_val(-0.60 * wUp, 1.76 * rec, wKick);
    knR = lerp_val(0.86 * wUp, 0.10 + 0.26 * (1.0 - rec), wKick);
    footR = -0.46 * air;
    hipYawR = -0.14 * wKick * rec;
    shLx = -0.52 * air; shRx = -0.64 * air; shLz = 0.90 * air + 0.12; shRz = 0.90 * air + 0.12;
    elL = 0.48; elR = 0.48;
    wristL = 0.26 * air; wristR = 0.26 * air;
  } else if (aux == 4) {
    // Side Volley
    const double air = std::sin(p * pi);
    const double wUp = smoothstep_kin(0.0, 0.34, p);
    const double wKick = smoothstep_kin(0.26, 0.56, p);
    const double rec = 1.0 - smoothstep_kin(0.68, 1.0, p);
    groundFlag = 0.0;
    yOff = 0.28 * air;
    roll = -0.92 * air;
    pitch = -0.46 * air;
    torsoYaw = (-0.38 + p * 1.08) * air;
    thL = -0.34 * air; knL = 0.84 * air + 0.12;
    thR = lerp_val(-1.12 * wUp, 1.24 * rec, wKick);
    knR = lerp_val(1.22 * wUp, 0.14 + 0.22 * (1.0 - rec), wKick);
    footR = lerp_val(-0.28, -0.44, wKick) * air;
    hipYawR = -0.22 * wKick * rec;
    footRollR = 0.22 * wKick * rec;
    shLx = 0.60 * air; shRx = -0.68 * air; shLz = 0.80 * air + 0.12; shRz = 0.70 * air + 0.12;
    elL = 0.50; elR = 0.50;
    wristL = -0.22 * air; wristR = 0.18 * air;
    head = 0.16 * air; headRoll = 0.36 * air;
  } else if (aux == 7) {
    // Acrobatic Scissor Volley
    const double air = std::sin(p * pi);
    const double wUp = smoothstep_kin(0.0, 0.34, p);
    const double wKick = smoothstep_kin(0.26, 0.56, p);
    const double rec = 1.0 - smoothstep_kin(0.68, 1.0, p);
    groundFlag = 0.0;
    yOff = 0.24 * air;
    roll = 0.94 * air * facingSign;
    pitch = -0.18 * air;
    torsoYaw = (-0.42 + p * 1.18) * air;
    thL = 0.34 * air; knL = 0.96 * air + 0.12;
    thR = lerp_val(-0.84 * wUp, 1.24 * rec, wKick);
    knR = lerp_val(1.14 * wUp, 0.14 + 0.22 * (1.0 - rec), wKick);
    footR = -0.42 * air;
    hipYawR = -0.20 * wKick * rec;
    shLx = 0.70 * air; shRx = -0.56 * air; shLz = 0.84 * air + 0.12; shRz = 0.78 * air + 0.12;
    elL = 0.45; elR = 0.45;
    wristL = -0.20 * air; wristR = 0.18 * air;
    headRoll = -0.32 * air * facingSign;
  } else {
    // Grounded Strike Biomechanics: 1=Power Shot, 3=Finesse Curler, 5=Knuckle/Driven Power, 6=Trivela
    const double k = aux == 5 ? 1.22 : aux == 6 ? 1.06 : aux == 3 ? 0.88 : 1.02;
    const double wUp = smoothstep_kin(0.0, 0.30, p);
    const double wWhip = smoothstep_kin(0.24, 0.50, p);
    const double wFollow = smoothstep_kin(0.44, 0.78, p);
    const double wRec = smoothstep_kin(0.66, 1.0, p);
    const double actEnv = std::sin(p * pi);

    thR = -1.12 * k * wUp * (1.0 - wWhip) + (1.16 * k * wWhip) * (1.0 - 0.68 * wRec);
    knR = (1.34 * k * wUp * (1.0 - wWhip * 0.90)) + (0.12 + 0.30 * wFollow * (1.0 - 0.45 * wRec));
    footR = lerp_val(-0.20 * wUp, aux == 3 ? -0.10 : -0.38, wWhip) * (1.0 - 0.54 * wRec);

    // Plant leg yields smoothly on load and pushes forward on follow-through
    thL = -0.15 * actEnv + 0.12 * wFollow * (1.0 - wRec);
    knL = 0.18 + 0.34 * actEnv;
    footL = 0.06 * actEnv;
    hipYawL = -0.16 * actEnv;
    footRollL = 0.10 * actEnv;

    lean = (0.14 * wUp * (1.0 - wWhip) + (aux == 5 ? 0.32 : -0.16 * k) * wWhip) * (1.0 - 0.64 * wRec);
    torsoYaw = (-0.36 * k * wUp + (aux == 6 ? -0.58 : 0.74 * k) * wWhip) * (1.0 - 0.52 * wRec);

    if (aux == 3) {
      roll = -0.28 * actEnv;
      hipRz = 0.34 * actEnv;
      hipYawR = -0.56 * actEnv;
      footRollR = 0.34 * actEnv;
    } else if (aux == 6) {
      roll = 0.24 * actEnv;
      hipRz = -0.34 * actEnv;
      hipLz = 0.14 * actEnv;
      hipYawR = 0.48 * actEnv;
      footRollR = -0.38 * actEnv;
    } else {
      roll = -0.16 * k * actEnv;
      hipYawR = -0.18 * actEnv;
      footRollR = 0.14 * actEnv;
    }

    // Counter-torque balancing arms + flared left wrist + trailing right hand
    shLx = 0.82 * k * actEnv;
    shLz = 0.56 * k * actEnv + 0.12;
    shLy = 0.30 * actEnv;
    shRx = -0.64 * k * actEnv;
    shRz = 0.36 * k * actEnv + 0.12;
    shRy = -0.24 * actEnv;
    elL = lerp_val(0.55, 0.44, actEnv);
    elR = lerp_val(0.55, 0.58, actEnv);
    elRollL = -0.30 * actEnv;
    elRollR = 0.26 * actEnv;
    wristL = -0.24 * actEnv;
    wristRollL = 0.26 * actEnv;
    wristR = 0.16 * actEnv;
    wristRollR = -0.12 * actEnv;

    head = 0.15 * wUp - 0.12 * wFollow;
    headYaw = -0.11 * wUp + 0.13 * wFollow;
    headRoll = -roll * 0.42;
  }

  out32[0] = thL; out32[1] = thR; out32[2] = knL; out32[3] = knR;
  out32[4] = hipLz; out32[5] = hipRz; out32[6] = hipYawL; out32[7] = hipYawR;
  out32[8] = footL; out32[9] = footR; out32[10] = footRollL; out32[11] = footRollR;
  out32[12] = shLx; out32[13] = shRx; out32[14] = shLz; out32[15] = shRz;
  out32[16] = shLy; out32[17] = shRy;
  out32[18] = elL; out32[19] = elR; out32[20] = elRollL; out32[21] = elRollR;
  out32[22] = wristL; out32[23] = wristR; out32[24] = wristRollL; out32[25] = wristRollR;
  out32[26] = lean; out32[27] = torsoYaw; out32[28] = roll;
  out32[29] = head; out32[30] = headYaw; out32[31] = headRoll;
  extra4[0] = yOff; extra4[1] = pitch; extra4[2] = hipOff; extra4[3] = groundFlag;
}

// 54. Passing Biomechanics (Inside Push / Cross / No-Look / Rabona / Backheel)
inline void solve_pass_kinematics_pro(double prog, int aux, int varCode, double facingSign,
                                      double* out32, double* extra4) noexcept {
  reset_pose32(out32, extra4);
  const double p = clamp_val(prog, 0.0, 1.0);
  const double pi = std::numbers::pi_v<double>;
  const double env = std::sin(p * pi);
  (void)facingSign;

  double thL = 0.0, thR = 0.0, knL = 0.14, knR = 0.14, hipLz = 0.0, hipRz = 0.0;
  double hipYawL = 0.0, hipYawR = 0.0, footL = 0.0, footR = 0.0, footRollL = 0.0, footRollR = 0.0;
  double shLx = 0.0, shRx = 0.0, shLz = 0.14, shRz = 0.14, shLy = 0.0, shRy = 0.0;
  double elL = 0.45, elR = 0.45, elRollL = 0.0, elRollR = 0.0;
  double wristL = 0.0, wristR = 0.0, wristRollL = 0.0, wristRollR = 0.0;
  double lean = 0.0, roll = 0.0, torsoYaw = 0.0, head = 0.0, headYaw = 0.0, headRoll = 0.0;

  if (aux == -2) {
    // Backheel Pass: quick glance back, sharp rear heel flick, soft glide recovery
    const double wind = smoothstep_kin(0.0, 0.34, p) * (1.0 - smoothstep_kin(0.30, 0.56, p));
    const double kickBack = smoothstep_kin(0.28, 0.58, p) * (1.0 - smoothstep_kin(0.62, 1.0, p));
    headYaw = 0.56 * env;
    headRoll = -0.10 * env;
    lean = 0.22 * env;
    thL = 0.28 * env; knL = 0.42 * env + 0.10; footL = 0.05 * env;
    thR = 0.34 * wind - 0.86 * kickBack;
    knR = 0.26 * wind + 0.90 * kickBack + 0.12;
    footR = 0.36 * kickBack;
    hipYawR = 0.20 * kickBack;
    shLx = 0.54 * env; shRx = -0.42 * env; shLz = 0.46 * env + 0.10; shRz = 0.46 * env + 0.10;
    wristL = -0.18 * env; wristR = 0.18 * env;
  } else if (aux == -1) {
    // Rabona Pass / Cross
    const double whip = smoothstep_kin(0.24, 0.54, p);
    const double rec = 1.0 - smoothstep_kin(0.62, 1.0, p);
    lean = 0.20 * env;
    roll = 0.26 * env;
    torsoYaw = -0.50 * env;
    thL = 0.12 * env; knL = 0.48 * env + 0.10; hipLz = 0.18 * env; hipYawL = -0.18 * env;
    hipRz = -0.60 * env; hipYawR = 0.36 * env;
    thR = lerp_val(-0.40 * smoothstep_kin(0.0, 0.34, p), 0.70 * rec, whip);
    knR = 0.74 * env + 0.14; footR = -0.24 * env; footRollR = -0.26 * env;
    shLz = 0.74 * env + 0.12; shRz = 0.62 * env + 0.12; shLx = 0.44 * env; shRx = -0.34 * env;
    elRollL = -0.24 * env; elRollR = 0.24 * env;
    wristL = -0.20 * env; wristR = 0.18 * env;
    head = 0.12 * env; headRoll = -0.14 * env;
  } else if (aux == 2) {
    // Lofted Cross / Long Driven Pass with graceful follow-through
    const double wUp = smoothstep_kin(0.0, 0.30, p);
    const double wWhip = smoothstep_kin(0.22, 0.50, p);
    const double wFollow = smoothstep_kin(0.44, 0.78, p);
    const double wRec = smoothstep_kin(0.64, 1.0, p);

    thR = -1.02 * wUp * (1.0 - wWhip) + (1.06 * wWhip) * (1.0 - 0.66 * wRec);
    knR = (1.22 * wUp * (1.0 - wWhip * 0.88)) + (0.14 + 0.28 * wFollow * (1.0 - 0.46 * wRec));
    footR = lerp_val(-0.18 * wUp, -0.28, wWhip) * (1.0 - 0.55 * wRec);
    hipRz = 0.22 * env;
    hipYawR = -0.42 * env;
    footRollR = 0.24 * env;

    thL = -0.14 * env + 0.10 * wFollow * (1.0 - wRec);
    knL = 0.18 + 0.30 * env; footL = 0.06 * env; hipYawL = -0.14 * env;
    lean = (0.10 * wUp * (1.0 - wWhip) - 0.15 * wWhip) * (1.0 - 0.66 * wRec);
    roll = -0.22 * env;
    torsoYaw = (-0.28 * wUp + 0.58 * wWhip) * (1.0 - 0.52 * wRec);

    shLx = 0.72 * env; shLz = 0.54 * env + 0.12; shLy = 0.22 * env;
    shRx = -0.56 * env; shRz = 0.36 * env + 0.12; shRy = -0.18 * env;
    elL = lerp_val(0.55, 0.46, env); elR = lerp_val(0.55, 0.54, env);
    wristL = -0.20 * env; wristRollL = 0.22 * env; wristR = 0.14 * env;
    head = 0.12 * wUp - 0.10 * wFollow;
    headRoll = 0.10 * env;
  } else {
    // Crisp Inside-Foot Push Pass (aux == 0, varCode == 1 triggers No-Look Pass)
    const double wUp = smoothstep_kin(0.0, 0.28, p);
    const double wWhip = smoothstep_kin(0.18, 0.48, p);
    const double wFollow = smoothstep_kin(0.40, 0.78, p);
    const double wRec = smoothstep_kin(0.62, 1.0, p);

    thR = -0.56 * wUp * (1.0 - wWhip) + (0.64 * wWhip) * (1.0 - 0.70 * wRec);
    knR = (0.72 * wUp * (1.0 - wWhip * 0.84)) + (0.16 + 0.24 * wFollow * (1.0 - 0.46 * wRec));
    footR = lerp_val(-0.08 * wUp, -0.04, wWhip) * (1.0 - 0.55 * wRec);
    hipRz = (varCode == 1 ? 0.38 : 0.26) * env;
    hipYawR = -0.62 * env;
    footRollR = 0.24 * env;

    thL = -0.12 * env + 0.10 * wFollow * (1.0 - wRec);
    knL = 0.20 + 0.26 * env; footL = 0.05 * env; hipYawL = -0.12 * env;
    lean = (0.08 * wUp * (1.0 - wWhip) + 0.04 * wWhip) * (1.0 - 0.65 * wRec);
    roll = -0.12 * env;
    torsoYaw = (varCode == 1 ? -0.28 * env : (-0.18 * wUp + 0.34 * wWhip) * (1.0 - 0.52 * wRec));

    shLx = 0.44 * env; shLz = 0.42 * env + 0.12; shLy = 0.14 * env;
    shRx = -0.34 * env; shRz = 0.30 * env + 0.12; shRy = -0.14 * env;
    elL = lerp_val(0.60, 0.50, env); elR = lerp_val(0.60, 0.54, env);
    elRollL = -0.18 * env; elRollR = 0.16 * env;
    wristL = -0.16 * env; wristRollL = 0.16 * env; wristR = 0.12 * env;

    head = 0.12 * wUp - 0.06 * wFollow;
    if (varCode == 1) {
      headYaw = -0.74 * env;
      headRoll = 0.12 * env;
    } else {
      headRoll = 0.07 * env;
    }
  }

  out32[0] = thL; out32[1] = thR; out32[2] = knL; out32[3] = knR;
  out32[4] = hipLz; out32[5] = hipRz; out32[6] = hipYawL; out32[7] = hipYawR;
  out32[8] = footL; out32[9] = footR; out32[10] = footRollL; out32[11] = footRollR;
  out32[12] = shLx; out32[13] = shRx; out32[14] = shLz; out32[15] = shRz;
  out32[16] = shLy; out32[17] = shRy;
  out32[18] = elL; out32[19] = elR; out32[20] = elRollL; out32[21] = elRollR;
  out32[22] = wristL; out32[23] = wristR; out32[24] = wristRollL; out32[25] = wristRollR;
  out32[26] = lean; out32[27] = torsoYaw; out32[28] = roll;
  out32[29] = head; out32[30] = headYaw; out32[31] = headRoll;
  extra4[0] = 0.0; extra4[1] = 0.0; extra4[2] = 0.0; extra4[3] = 1.0;
}

// 55. Tackles, Slide Tackles, Blocks & Turf Recovery Biomechanics (States 2, 3, 4)
inline void solve_tackle_kinematics_pro(double prog, int mode, int aux, int holds, int varCode,
                                        double facingSign, double timeSec, double* out32, double* extra4) noexcept {
  reset_pose32(out32, extra4);
  const double p = clamp_val(prog, 0.0, 1.0);
  const double pi = std::numbers::pi_v<double>;

  double thL = 0.0, thR = 0.0, knL = 0.14, knR = 0.14, hipLz = 0.0, hipRz = 0.0;
  double hipYawL = 0.0, hipYawR = 0.0, footL = 0.0, footR = 0.0, footRollL = 0.0, footRollR = 0.0;
  double shLx = 0.0, shRx = 0.0, shLz = 0.14, shRz = 0.14, shLy = 0.0, shRy = 0.0;
  double elL = 0.45, elR = 0.45, elRollL = 0.0, elRollR = 0.0;
  double wristL = 0.0, wristR = 0.0, wristRollL = 0.0, wristRollR = 0.0;
  double lean = 0.0, pitch = 0.0, roll = 0.0, torsoYaw = 0.0;
  double head = 0.0, headYaw = 0.0, headRoll = 0.0, yOff = 0.0, hipOff = 0.0;
  double groundFlag = 1.0;

  if (mode == 2) {
    const double drop = smoothstep_kin(0.0, 0.18, p) * (1.0 - smoothstep_kin(0.26, 0.54, p));
    const double snap = smoothstep_kin(0.12, 0.46, p) * (1.0 - smoothstep_kin(0.64, 1.0, p));
    const double rec = smoothstep_kin(0.64, 1.0, p);

    if (aux == 1) {
      yOff = -0.08 * (drop + snap * 0.7);
      roll = 0.42 * snap - 0.12 * drop; lean = 0.24 * (drop + snap); torsoYaw = -0.44 * snap;
      thL = 0.28 * snap + 0.18 * drop; thR = 0.44 * snap + 0.18 * drop;
      knL = 0.56 * snap + 0.28 * drop + 0.10; knR = 0.48 * snap + 0.28 * drop + 0.10;
      hipLz = 0.22 * snap; hipRz = -0.24 * snap;
      shLx = 0.42; elL = 1.54; shLz = 0.10; elRollL = 0.56; wristL = 0.12;
      shRx = -0.28; elR = 0.85; shRz = 0.54; wristR = -0.18;
      headRoll = -0.18 * snap;
    } else if (aux == 2) {
      hipOff = -0.25 * snap - 0.08 * drop;
      thR = 1.40 * snap - 0.34 * drop; knR = 0.06 + 0.24 * rec; footR = 0.40 * snap;
      thL = -0.76 * snap + 0.24 * drop; knL = 0.96 * snap + 0.32 * drop; footL = -0.26 * snap;
      lean = 0.52 * snap + 0.16 * drop; torsoYaw = 0.42 * snap;
      shLz = 0.90 * snap + 0.12; shRz = 0.90 * snap + 0.12; shLx = -0.40 * snap; shRx = -0.40 * snap;
      wristL = -0.26 * snap; wristR = -0.26 * snap; wristRollL = 0.22 * snap; wristRollR = 0.22 * snap;
      head = -0.18 * snap;
    } else if (aux == 3) {
      yOff = -0.07 * snap;
      torsoYaw = -0.60 * snap + 0.16 * drop;
      roll = 0.24 * snap; lean = 0.30 * snap;
      hipRz = -0.58 * snap; hipYawR = -0.60 * snap; footRollR = 0.34 * snap;
      thR = 0.94 * snap - 0.20 * drop; knR = 0.86 * snap; footR = -0.32 * snap;
      thL = -0.18 * snap; knL = 0.64 * (drop + snap) + 0.10; hipYawL = -0.18 * snap;
      shLx = 0.64 * snap; shRx = -0.44 * snap; shLz = 0.80 * snap + 0.12; shRz = 0.72 * snap + 0.12;
      wristL = -0.22 * snap; wristR = 0.18 * snap;
    } else if (aux == 4) {
      yOff = -0.14 * (drop + snap * 0.8);
      hipLz = 0.38 * snap; hipRz = 0.38 * snap; hipYawL = -0.24 * snap; hipYawR = -0.24 * snap;
      torsoYaw = 0.66 * snap; roll = -0.16 * snap; lean = 0.22 * snap;
      thR = 0.62 * snap; knR = 0.34 * snap; footR = -0.24 * snap;
      thL = 0.12 * snap; knL = 0.78 * snap + 0.15;
      shLx = -0.26 * (drop + snap); shRx = -0.26 * (drop + snap);
      shLz = -0.08 * (drop + snap) + 0.12 * rec; shRz = -0.08 * (drop + snap) + 0.12 * rec;
      elL = lerp_val(0.45, 1.50, drop + snap); elR = elL;
      elRollL = 0.44 * (drop + snap); elRollR = elRollL;
      wristL = 0.22 * (drop + snap); wristR = wristL;
    } else {
      yOff = -0.08 * drop;
      thR = 1.24 * snap - 0.26 * drop; knR = 0.08 + 0.24 * drop + 0.24 * rec; footR = 0.34 * snap;
      thL = -0.60 * snap + 0.18 * drop; knL = 1.04 * snap + 0.34 * drop; footL = -0.24 * snap;
      lean = 0.44 * snap + 0.18 * drop; torsoYaw = 0.38 * snap;
      shLz = 0.84 * snap + 0.12; shRz = 0.84 * snap + 0.12; shLx = -0.34 * snap; shRx = -0.34 * snap;
      wristL = -0.22 * snap; wristR = -0.22 * snap;
      head = -0.16 * snap;
    }
  } else if (mode == 3) {
    const double e = smoothstep_kin(0.0, 0.16, p);
    const double mid = smoothstep_kin(0.16, 0.52, p);
    const double settle = smoothstep_kin(0.64, 1.0, p);
    groundFlag = 0.0;

    if (aux == 1) {
      pitch = -1.30 * e + settle * 0.48;
      roll = 0.32 * std::sin(p * pi);
      hipOff = -0.68 * e + settle * 0.24;
      thR = 0.56 * e + 0.22 * std::sin(mid * pi); knR = 0.06; footR = -0.32 * e; hipRz = -0.28 * e;
      hipYawR = -0.24 * e; footRollR = 0.26 * e;
      thL = 0.42 * mid; knL = 1.20 * e; hipLz = 0.38 * e;
      lean = 0.34 * e; torsoYaw = 0.42 * e;
      shLx = -1.10 * e + settle * 0.84; shRx = 0.72 * e;
      shLz = 0.76 * e + 0.12; shRz = 0.76 * e + 0.12; elL = 0.38; elR = 0.64;
      elRollL = 0.52 * e; wristL = 0.92 * e * (1.0 - settle * 0.6);
      wristR = -0.22 * e;
      head = -0.24 * e;
    } else if (aux == 2) {
      pitch = -0.94 * e + settle * 0.38;
      roll = -0.44 * e;
      hipOff = -0.60 * e + settle * 0.20;
      thR = 0.44 * e; knR = 0.06; footR = -0.22 * e; hipRz = -0.18 * e;
      thL = 0.18 * e; knL = 1.30 * e; hipLz = 0.32 * e;
      lean = 0.18 * e; torsoYaw = 0.56 * e;
      shLx = -0.28 * e; shRx = -0.28 * e; shLz = -0.06 * e; shRz = -0.06 * e; elL = lerp_val(0.45, 1.52, e); elR = elL;
      wristL = 0.20 * e; wristR = 0.20 * e;
    } else {
      pitch = -1.24 * e + settle * 0.44;
      hipOff = -0.66 * e + settle * 0.24;
      thR = 0.42 * e; knR = 0.05; footR = -0.28 * e; hipRz = -0.16 * e;
      hipYawR = -0.18 * e; footRollR = 0.18 * e;
      thL = 0.08; knL = 1.42 * e; hipLz = 0.28 * e;
      lean = 0.36 * e; torsoYaw = 0.26 * e;
      shLx = -1.04 * e + settle * 0.84; shRx = -0.60 * e + settle * 0.56;
      shLz = 0.56 * e + settle * 0.34 + 0.10; shRz = 0.56 * e + settle * 0.34 + 0.10; elL = 0.40; elR = 0.54;
      elRollL = 0.55 * e; wristL = 0.94 * e * (1.0 - settle * 0.65);
      wristR = -0.20 * e;
      roll = std::sin(p * pi) * 0.18;
      head = -0.22 * e;
    }
  } else {
    groundFlag = 0.0;
    if (aux == 1) {
      const double e = 1.0 - smoothstep_kin(0.16, 1.0, p);
      const double push = std::sin(p * pi);
      pitch = -1.20 * e; hipOff = -0.64 * e; lean = 0.36 * e + 0.18 * push;
      thL = 0.14 + 0.36 * push; knL = 0.86 * e + 0.44 * push + 0.10;
      thR = 0.32 * e; knR = 0.12 + (1.0 - e) * 0.34;
      shLx = -0.80 * e + 0.50 * push; shRx = -0.56 * e + 0.40 * push;
      wristL = 0.80 * e; wristR = 0.40 * push;
      head = -0.16 * e;
    } else if (aux >= 2) {
      const double land = 1.0 - smoothstep_kin(0.08, 0.44, p);
      const double pushUp = smoothstep_kin(0.16, 0.56, p) * (1.0 - smoothstep_kin(0.68, 1.0, p));
      const double stand = smoothstep_kin(0.56, 1.0, p);
      if (aux == 4) {
        pitch = 0.92 * land + 0.34 * pushUp;
        roll = 0.26 * land * facingSign;
        hipOff = -0.56 * land - 0.32 * pushUp;
        lean = 0.28 * pushUp + 0.10 * (1.0 - stand);
        head = -0.24 * land - 0.12 * pushUp;
        thL = 0.25 * land + 0.60 * pushUp; knL = 0.42 * land + 1.12 * pushUp + 0.14 * (1.0 - stand);
        thR = -0.10 * land + 0.12 * pushUp; knR = 0.36 * land + 0.84 * pushUp + 0.14 * (1.0 - stand);
        if (holds == 1) {
          shLx = 1.32 * land + 1.10 * pushUp + 0.96 * stand; shRx = shLx;
          shLz = 0.14; shRz = 0.14; elL = 1.28; elR = 1.28;
        } else {
          shLx = 1.70 * land + 1.26 * pushUp + 0.30 * stand;
          shRx = 1.48 * land + 1.14 * pushUp + 0.30 * stand;
          shLz = 0.28 * land + 0.20 * pushUp + 0.10; shRz = 0.26 * land + 0.20 * pushUp + 0.10;
          elL = 0.85 * land + 0.38 * pushUp + 0.24; elR = 0.72 * land + 0.42 * pushUp + 0.24;
          wristL = 0.70 * pushUp; wristR = 0.70 * pushUp;
        }
      } else {
        const double sLoc = (aux == 2 ? 1.0 : -1.0) * facingSign;
        const bool isRLead = sLoc > 0.0;
        roll = sLoc * (1.36 * land + 0.38 * pushUp);
        torsoYaw = sLoc * (0.24 * land - 0.18 * pushUp);
        hipOff = -0.54 * land - 0.30 * pushUp;
        lean = 0.34 * pushUp + 0.14 * (1.0 - stand);
        head = -0.22 * land - 0.12 * pushUp;
        headYaw = -sLoc * 0.22 * land;
        const double leadTh = -0.12 * land + 0.22 * pushUp;
        const double leadKn = 0.34 * land + 0.92 * pushUp + 0.14 * (1.0 - stand);
        const double topTh = 0.26 * land + 0.66 * pushUp;
        const double topKn = 0.62 * land + 1.16 * pushUp + 0.14 * (1.0 - stand);
        if (isRLead) { thR = leadTh; knR = leadKn; thL = topTh; knL = topKn; }
        else { thL = leadTh; knL = leadKn; thR = topTh; knR = topKn; }
        if (holds == 1) {
          shLx = 1.62 * land + 1.06 * pushUp + 0.96 * stand; shRx = shLx;
          shLz = 0.16; shRz = 0.16;
          elL = 1.15 * land + 1.32 * (1.0 - land); elR = elL;
        } else {
          const double leadSx = 2.00 * land + 1.16 * pushUp + 0.28 * stand;
          const double leadSz = 0.12 * land + 0.26 * pushUp + 0.10;
          const double leadEl = 0.52 * land + 0.28 * pushUp + 0.24;
          const double topSx = 1.90 * land + 0.90 * pushUp + 0.28 * stand;
          const double topSz = 0.18 * land + 0.42 * pushUp + 0.10;
          const double topEl = 0.62 * land + 0.72 * pushUp + 0.24;
          if (isRLead) {
            shRx = leadSx; shRz = leadSz; elR = leadEl; wristR = 0.66 * pushUp;
            shLx = topSx; shLz = topSz; elL = topEl; wristL = 0.50 * pushUp;
          } else {
            shLx = leadSx; shLz = leadSz; elL = leadEl; wristL = 0.66 * pushUp;
            shRx = topSx; shRz = topSz; elR = topEl; wristR = 0.50 * pushUp;
          }
        }
      }
    } else if (varCode == 1) {
      const double trip = smoothstep_kin(0.0, 0.28, p);
      const double writhe = smoothstep_kin(0.28, 0.72, p) * (1.0 - smoothstep_kin(0.72, 1.0, p));
      const double stand = smoothstep_kin(0.68, 1.0, p);
      pitch = (1.42 * trip - 0.18 * writhe) * (1.0 - stand);
      hipOff = (-0.70 * trip - 0.04 * writhe) * (1.0 - stand);
      lean = -0.26 * (1.0 - trip) + 0.22 * stand;
      head = -0.34 * trip;
      headYaw = 0.56 * writhe;
      thL = -0.22 * trip + 0.46 * stand; knL = 0.35 * trip + 0.92 * stand + 0.12;
      thR = 0.18 * trip; knR = 0.84 * writhe + 0.20 * stand + 0.12;
      shLx = 1.16 * trip + 0.92 * stand; shRx = 1.06 * trip + 0.92 * stand;
      shLz = 0.54 * trip + 0.10; shRz = 0.54 * trip + 0.10; elL = 0.72; elR = 0.72;
      wristL = 0.44 * stand; wristR = 0.44 * stand;
    } else if (varCode == 2) {
      const double rollT = smoothstep_kin(0.0, 0.42, p);
      const double appeal = smoothstep_kin(0.36, 0.78, p) * (1.0 - smoothstep_kin(0.82, 1.0, p));
      const double stand = smoothstep_kin(0.76, 1.0, p);
      pitch = (1.12 * std::sin(clamp_val(p * 1.45, 0.0, 1.0) * pi)) * (1.0 - stand);
      roll = 1.30 * rollT * (1.0 - stand);
      hipOff = -0.62 * (1.0 - stand * 0.85);
      thL = 0.54 * appeal; knL = 1.14 * appeal + 0.20;
      thR = 0.25 * rollT; knR = 0.66 * appeal + 0.12;
      shRx = 1.92 * appeal + 0.44 * stand; shRz = 0.82 * appeal + 0.10; elR = 0.26;
      shLx = 1.12 * rollT; shLz = 0.44; elL = 0.84;
      wristR = -0.32 * appeal; wristL = 0.40 * stand;
      headYaw = -0.38 * appeal;
    } else {
      const double trip = smoothstep_kin(0.0, 0.24, p);
      const double clutch = smoothstep_kin(0.24, 0.68, p) * (1.0 - smoothstep_kin(0.68, 1.0, p));
      const double stand = smoothstep_kin(0.68, 1.0, p);
      const double pulse = std::sin(timeSec * 10.0) * 0.08 * clutch;
      pitch = (1.36 * trip) * (1.0 - stand) + 0.26 * clutch;
      roll = 0.36 * trip * (1.0 - stand) + pulse;
      hipOff = (-0.70 * trip) * (1.0 - stand) - 0.28 * clutch;
      thR = 0.80 * clutch + 0.14 * trip; knR = 1.34 * clutch + 0.24 * trip + 0.12;
      thL = 0.12 * trip + 0.50 * stand; knL = 0.38 * trip + 0.90 * stand + 0.12;
      shLx = 1.22 * trip + 1.12 * clutch + 0.82 * stand;
      shRx = 1.16 * trip + 1.12 * clutch + 0.82 * stand;
      shLz = 0.48 * trip - 0.18 * clutch + 0.10; shRz = 0.48 * trip - 0.18 * clutch + 0.10;
      elL = 0.82 + 0.44 * clutch; elR = 0.82 + 0.44 * clutch;
      wristL = 0.34 * clutch; wristR = 0.34 * clutch;
      head = -0.28 * trip + 0.22 * clutch;
    }
  }

  out32[0] = thL; out32[1] = thR; out32[2] = knL; out32[3] = knR;
  out32[4] = hipLz; out32[5] = hipRz; out32[6] = hipYawL; out32[7] = hipYawR;
  out32[8] = footL; out32[9] = footR; out32[10] = footRollL; out32[11] = footRollR;
  out32[12] = shLx; out32[13] = shRx; out32[14] = shLz; out32[15] = shRz;
  out32[16] = shLy; out32[17] = shRy;
  out32[18] = elL; out32[19] = elR; out32[20] = elRollL; out32[21] = elRollR;
  out32[22] = wristL; out32[23] = wristR; out32[24] = wristRollL; out32[25] = wristRollR;
  out32[26] = lean; out32[27] = torsoYaw; out32[28] = roll;
  out32[29] = head; out32[30] = headYaw; out32[31] = headRoll;
  extra4[0] = yOff; extra4[1] = pitch; extra4[2] = hipOff; extra4[3] = groundFlag;
}

// 56. 32-DOF Hierarchical Rate-Matched Pose Blend + 7 Coupled Springs + Ground-Foot Contact IK
// springBuf16: [lean, leanV, roll, rollV, yaw, yawV, head, headV, arm, armV, leg, legV, squat, squatV, prevAccel, prevTurn]
// ikOut4: [yOffFinal, hipY, pitchFinal, hipOffFinal]
inline void solve_limb_spring_ik_pro(const double* target32, double* state32, double* spring16,
                                     const double* extra4, double dt, double h, int state, int prevState,
                                     int aux, bool skillOrTrap, double accel, double turnRate,
                                     int seed, double landImpact, bool snap,
                                     double* out32, double* ikOut4) noexcept {
  const double targetYOff = extra4[0];
  const double targetPitch = extra4[1];
  const double targetHipOff = extra4[2];
  const bool ground = extra4[3] > 0.5;

  const double thighL = 0.44 * h, shinL = 0.465 * h;
  auto compute_hip_y = [&](double thL, double knL, double thR, double knR) noexcept {
    if (ground) {
      const double fl = thighL * std::cos(thL) + shinL * std::cos(thL - knL);
      const double fr = thighL * std::cos(thR) + shinL * std::cos(thR - knR);
      return std::max(fl, fr) + 0.025 * h;
    }
    double hy = 0.93 * h + targetHipOff * h;
    if (state == 4 || state == 3 || (state == 6 && aux != 0)) {
      hy = std::max(0.24 * h, hy);
    }
    return hy;
  };

  if (snap || dt <= 0.0) {
    for (int i = 0; i < 32; ++i) {
      state32[i] = target32[i];
      out32[i] = target32[i];
    }
    for (int i = 0; i < 14; ++i) spring16[i] = 0.0;
    spring16[14] = accel;
    spring16[15] = turnRate;
    ikOut4[0] = targetYOff;
    ikOut4[1] = compute_hip_y(target32[0], target32[2], target32[1], target32[3]);
    ikOut4[2] = targetPitch;
    ikOut4[3] = targetHipOff;
    return;
  }

  const bool explosive = (state == 1 || state == 2 || state == 3 || state == 6 || state == 8);
  const bool airOrSkill = (state == 5 || (state == 0 && (aux >= 1 || skillOrTrap)));
  const bool recovering = (state == 4);
  const bool leavingAction = (prevState != 0 && state == 0);

  // Hierarchical biomechanical tracking rates: proximal (hips/torso) lead; distal (wrists/ankles/head) overlap smoothly
  const double coreRate = explosive ? 20.5 : airOrSkill ? 17.5 : recovering ? 14.0 : leavingAction ? 12.5 : 17.0;
  const double limbRate = explosive ? 19.5 : airOrSkill ? 17.0 : recovering ? 13.5 : leavingAction ? 13.0 : 16.5;
  const double distalRate = explosive ? 15.5 : airOrSkill ? 14.0 : recovering ? 11.5 : leavingAction ? 11.0 : 13.5;
  const double hipRate = explosive ? 18.0 : recovering ? 13.5 : leavingAction ? 12.0 : 16.0;

  const double aCore = 1.0 - std::exp(-coreRate * dt);
  const double aLimb = 1.0 - std::exp(-limbRate * dt);
  const double aDist = 1.0 - std::exp(-distalRate * dt);
  const double ah = 1.0 - std::exp(-hipRate * dt);

  for (int i = 0; i < 32; ++i) {
    double a = aLimb;
    if (i == 0 || i == 1 || i == 4 || i == 5 || i == 6 || i == 7 || i == 26 || i == 27 || i == 28) a = aCore;
    else if ((i >= 8 && i <= 11) || (i >= 18 && i <= 25) || i >= 29) a = aDist;

    if (i == 27 && std::abs(target32[i] - state32[i]) > std::numbers::pi_v<double>) {
      state32[i] += ang_diff_c20(state32[i], target32[i]) * a;
    } else {
      state32[i] += (target32[i] - state32[i]) * a;
    }
  }

  // Secondary spring-damper channels (impacts, jumps, tackles, abrupt cuts, kick whip)
  const double stepDt = std::min(dt, 0.033);
  const double dAccel = accel - spring16[14];
  const double dTurn = turnRate - spring16[15];
  spring16[14] = accel;
  spring16[15] = turnRate;

  if (std::abs(dAccel) > 5.2) spring16[1] += clamp_val(-dAccel * 0.042, -1.45, 1.45);
  if (std::abs(dTurn) > 4.6) spring16[5] += clamp_val(dTurn * 0.055, -1.4, 1.4);
  if (state == 1 && prevState != 1) {
    spring16[9] += 1.05;  // natural shoulder-wrist counter-snap on kick entry
    spring16[11] += 0.65;
  }
  if (state == 10 && prevState != 10) {
    spring16[1] += 2.0;
    spring16[3] += (seed % 2 ? 1.0 : -1.0) * 1.9;
    spring16[7] += 2.4;
    spring16[9] += 2.3;
  }
  const double impact = std::max(0.0, landImpact);
  if ((prevState == 6 && state == 4) || (prevState == 5 && state == 0) || (prevState != 4 && state == 4) || impact > 0.15) {
    const double mul = impact > 0.15 ? clamp_val(impact, 0.55, 1.55) : 1.0;
    spring16[1] += 1.45 * mul;
    spring16[7] += 2.1 * mul;
    spring16[9] += 2.0 * mul;
    spring16[11] += 1.85 * mul;
    spring16[13] += 2.35 * mul; // soft cushioned landing squat
  }

  auto step_spring = [&](int idx, double w2, double damp, double lim) noexcept {
    double nv = spring16[idx + 1] + (-w2 * spring16[idx] - damp * spring16[idx + 1]) * stepDt;
    double nk = clamp_val(spring16[idx] + nv * stepDt, -lim, lim);
    spring16[idx] = nk;
    spring16[idx + 1] = nv;
  };
  step_spring(0, 52.0, 11.2, 0.30); // lean (critically smoothed)
  step_spring(2, 48.0, 10.6, 0.30); // roll
  step_spring(4, 54.0, 11.4, 0.30); // yaw
  step_spring(6, 62.0, 12.0, 0.28); // head
  step_spring(8, 46.0, 10.2, 0.30); // arm + distal follow-through
  step_spring(10, 56.0, 11.6, 0.30); // leg + ankle follow-through
  step_spring(12, 58.0, 12.6, 0.28); // squat / landing shock absorption

  const double squat = std::max(0.0, spring16[12]);

  for (int i = 0; i < 32; ++i) out32[i] = state32[i];
  out32[0] += squat * 0.46;
  out32[1] += squat * 0.46;
  out32[2] = std::max(0.02, out32[2] + spring16[10] * 0.48 + squat * 0.94);
  out32[3] = std::max(0.02, out32[3] + spring16[10] * 0.48 + squat * 0.94);
  out32[8] += spring16[10] * 0.20 + squat * 0.26;
  out32[9] += spring16[10] * 0.20 + squat * 0.26;
  out32[12] += spring16[8] * 0.42;
  out32[13] += spring16[8] * 0.32;
  out32[14] += std::abs(spring16[8]) * 0.34 + squat * 0.32;
  out32[15] += std::abs(spring16[8]) * 0.34 + squat * 0.32;
  out32[18] += spring16[8] * 0.26 + squat * 0.18;
  out32[19] += spring16[8] * 0.26 + squat * 0.18;
  out32[22] += spring16[8] * 0.22 - squat * 0.34;
  out32[23] += spring16[8] * 0.22 - squat * 0.34;
  out32[26] += spring16[0] + squat * 0.30;
  out32[27] += spring16[4];
  out32[28] += spring16[2];
  out32[29] += spring16[6] - squat * 0.14;

  const double targetHy = compute_hip_y(out32[0], out32[2], out32[1], out32[3]);
  ikOut4[0] = ikOut4[0] + (targetYOff - squat * 0.16 - ikOut4[0]) * ah;
  ikOut4[1] = ikOut4[1] + (targetHy - ikOut4[1]) * ah;
  if (std::abs(targetPitch - ikOut4[2]) > std::numbers::pi_v<double>) {
    ikOut4[2] += ang_diff_c20(ikOut4[2], targetPitch) * aCore;
  } else {
    ikOut4[2] += (targetPitch - ikOut4[2]) * aCore;
  }
  ikOut4[3] = targetHipOff;
}

// ===========================================================================
// #57. Viscoelastic Hertzian ball deformation bounce + anisotropic spin grip
// ===========================================================================
inline void solve_ball_deformation_bounce(
  double vx, double vy, double vz,
  double wx, double wy, double wz,
  double impactVy, double turfWear, double moisture,
  double baseRest, bool isIndoor,
  double* out6
) noexcept {
  const double vImp = std::max(0.0, std::abs(impactVy));
  const double wear = isIndoor ? 0.0 : clamp_val(turfWear, 0.0, 0.45);
  const double wet = isIndoor ? 0.0 : clamp_val(moisture, 0.0, 1.0);
  const double rBall = isIndoor ? 0.10 : 0.11;

  // High-speed viscoelastic compression hysteresis: harder impacts flatten the bladder
  // more, increasing internal damping and slightly lowering effective restitution.
  const double compStrain = clamp_val((vImp - 3.0) / 24.0, 0.0, 1.0);
  const double hystLoss = isIndoor
    ? (0.045 * compStrain + 0.055 * compStrain * compStrain)
    : (0.075 * compStrain + 0.090 * compStrain * compStrain + wear * 0.06);
  const double effRest = clamp_val(baseRest * (1.0 - hystLoss) * (1.0 - wet * 0.12), 0.18, 0.86);
  const double newVy = vImp > 0.05 ? vImp * effRest : 0.0;

  // Relative contact slip velocity at bottom pole of the sphere: v_slip = v_t + w x r_bot
  // with r_bot = (0, -rBall, 0) => (w x r_bot)_x = wz * rBall, (w x r_bot)_z = -wx * rBall.
  const double slipX = vx + wz * rBall;
  const double slipZ = vz - wx * rBall;
  const double slipSpd = std::hypot(slipX, slipZ);

  // Surface tangential friction & bite: parquet slides cleaner; damp grass skids; dry turf grips spin.
  const double muBase = isIndoor ? 0.24 : (0.48 - wet * 0.21 + wear * 0.10);
  const double gripFrac = slipSpd > 0.02
    ? clamp_val((muBase * (1.0 + compStrain * 0.35) * vImp * 0.12) / (slipSpd + 0.35), 0.0, isIndoor ? 0.42 : 0.62)
    : 0.0;

  const double jX = -slipX * gripFrac * 0.42;
  const double jZ = -slipZ * gripFrac * 0.42;

  // Backspin checks / topspin skids forward (coupled cleanly with tangential impulse).
  double outVx = vx + jX;
  double outVz = vz + jZ;

  // Small extra forward skid on wet grass when ball has speed & minimal backspin
  if (!isIndoor && wet > 0.25 && vImp > 1.2) {
    const double skidBoost = 1.0 + wet * 0.06 * (1.0 - clamp_val(std::abs(wx) + std::abs(wz), 0.0, 12.0) / 16.0);
    outVx *= skidBoost;
    outVz *= skidBoost;
  }

  // Angular velocity update from tangential contact torque (I = 2/3 m r^2 -> dw = (r x J)/I)
  const double invIR = 1.5 / rBall;
  double outWx = wx + jZ * invIR * 0.48;
  double outWz = wz - jX * invIR * 0.48;
  const double spinYDrag = isIndoor ? 0.88 : (0.80 - wear * 0.08 + wet * 0.08);
  double outWy = wy * clamp_val(spinYDrag, 0.55, 0.96);

  // Gentle vertical energy cap & realistic low-speed spin decay
  outWx = clamp_val(outWx, -42.0, 42.0);
  outWy = clamp_val(outWy, -28.0, 28.0);
  outWz = clamp_val(outWz, -42.0, 42.0);

  out6[0] = outVx;
  out6[1] = newVy;
  out6[2] = outVz;
  out6[3] = outWx;
  out6[4] = outWy;
  out6[5] = outWz;
}

// ===========================================================================
// #58. Reynolds drag-crisis & Karman vortex knuckleball aerodynamics
// ===========================================================================
inline void solve_aero_knuckle_drag(
  double x, double y, double z,
  double vx, double vy, double vz,
  double wx, double wy, double wz,
  double airDensity, double dt, double timeSec, double dragMul,
  double* out6
) noexcept {
  const double spd = std::sqrt(vx * vx + vy * vy + vz * vz);
  if (spd < 1.0 || dt <= 0.0) {
    out6[0] = vx; out6[1] = vy; out6[2] = vz;
    out6[3] = 1.0; out6[4] = 0.0; out6[5] = 0.0;
    return;
  }

  const double rho = clamp_val(airDensity, 0.72, 1.18);
  // Reynolds drag-crisis transition: smooth laminar Cd (~0.47) drops to turbulent Cd (~0.21)
  // around 18-24 m/s so firm drives carry sharper than floaters before dipping abruptly.
  const double reMid = 20.5;
  const double crisisSig = 1.0 / (1.0 + std::exp(-(spd - reMid) * 0.38));
  const double cdRatio = (1.0 - 0.36 * crisisSig) * clamp_val(dragMul, 0.65, 1.35);

  // Subtle differential drag adjustment relative to baseline constant Cd already in step_ball
  const double kDiff = (cdRatio - 1.0) * 0.022 * rho * spd;
  const double dragScale = std::exp(-kDiff * dt);
  double dvx = vx * (dragScale - 1.0);
  double dvy = vy * (dragScale - 1.0);
  double dvz = vz * (dragScale - 1.0);

  // Unsteady Karman vortex knuckleball oscillation for hard, low-spin airborne strikes
  const double spinMag = std::sqrt(wx * wx + wy * wy + wz * wz);
  const double lowSpinFactor = clamp_val(1.0 - spinMag / 5.5, 0.0, 1.0);
  const double speedFactor = clamp_val((spd - 14.5) / 14.0, 0.0, 1.0);
  const double knuckleAmp = lowSpinFactor * lowSpinFactor * speedFactor * rho;

  double latAcc = 0.0;
  double dipAcc = 0.0;
  if (knuckleAmp > 0.01 && y > 0.45) {
    const double hs = std::hypot(vx, vz);
    if (hs > 1.0) {
      const double rx = -vz / hs;
      const double rz = vx / hs;
      const double phaseSeed = (x * 0.17 + z * 0.23) * 0.25;
      // Dual incommensurate vortex shedding frequencies create non-repetitive swerve + late dip
      const double oscLat = 0.65 * std::sin(timeSec * 11.4 + phaseSeed)
                          + 0.35 * std::sin(timeSec * 19.7 - phaseSeed * 1.6);
      const double oscVert = 0.55 * std::cos(timeSec * 13.8 + phaseSeed * 0.8) - 0.45;
      latAcc = knuckleAmp * 2.65 * oscLat;
      // Late drag-crisis dip peaks slightly as ball slows through the transition band
      const double lateDip = (0.35 + 0.65 * std::exp(-((spd - 19.0) * (spd - 19.0)) / 36.0));
      dipAcc = knuckleAmp * 1.85 * oscVert * lateDip;
      dvx += rx * latAcc * dt;
      dvz += rz * latAcc * dt;
      dvy += dipAcc * dt;
    }
  }

  out6[0] = vx + dvx;
  out6[1] = vy + dvy;
  out6[2] = vz + dvz;
  out6[3] = cdRatio;
  out6[4] = latAcc;
  out6[5] = dipAcc;
}

// ===========================================================================
// #59. Iterative Gauss-Seidel multi-body impulse solver for dense player packs
// ===========================================================================
inline int solve_multi_body_impulse_pro(
  double* pBuf, int count, int stride, int iters, double dt
) noexcept {
  if (!pBuf || count < 2 || stride < 16) return 0;
  const int nIters = std::max(1, std::min(iters, 6));
  const double safeDt = clamp_val(dt, 0.004, 0.05);
  const double slop = 0.008;
  const double baumgarte = 0.36;
  const double muTang = 0.24;
  int resolvedContacts = 0;

  for (int it = 0; it < nIters; ++it) {
    for (int i = 0; i < count; ++i) {
      double* A = pBuf + i * stride;
      const double fixA = A[9];
      const double radA = std::max(0.20, A[5]);
      const double massA = std::max(45.0, A[7]) * (1.0 + (A[8] - 70.0) * 0.005);
      const double invMA = fixA > 0.5 ? 0.0 : (1.0 / massA);

      for (int j = i + 1; j < count; ++j) {
        double* B = pBuf + j * stride;
        const double fixB = B[9];
        if (fixA > 0.5 && fixB > 0.5) continue;

        const double dx = B[0] - A[0];
        const double dz = B[2] - A[2];
        const double minDist = radA + std::max(0.20, B[5]);
        const double distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist) continue;

        const double dist = std::sqrt(std::max(1e-8, distSq));
        const double nx = dist > 1e-4 ? dx / dist : 1.0;
        const double nz = dist > 1e-4 ? dz / dist : 0.0;
        const double pen = minDist - dist;
        const double massB = std::max(45.0, B[7]) * (1.0 + (B[8] - 70.0) * 0.005);
        const double invMB = fixB > 0.5 ? 0.0 : (1.0 / massB);
        const double invSum = invMA + invMB;
        if (invSum <= 1e-8) continue;

        if (it == 0) ++resolvedContacts;

        // Baumgarte positional correction (softened by slop to avoid jitter)
        const double corrMag = (std::max(0.0, pen - slop) * baumgarte) / invSum;
        if (invMA > 0.0) {
          A[0] -= nx * corrMag * invMA;
          A[2] -= nz * corrMag * invMA;
        }
        if (invMB > 0.0) {
          B[0] += nx * corrMag * invMB;
          B[2] += nz * corrMag * invMB;
        }

        // Relative velocity along contact normal
        const double rvx = B[3] - A[3];
        const double rvz = B[4] - A[4];
        const double vn = rvx * nx + rvz * nz;
        const double bias = std::max(0.0, pen - slop) * 0.25 / safeDt;

        if (vn < 0.0 || pen > slop * 2.0) {
          const double e = (A[10] != B[10]) ? 0.14 : 0.06;
          double jn = (-(1.0 + e) * std::min(0.0, vn) + bias * 0.12) / invSum;
          jn = clamp_val(jn, 0.0, 420.0);

          const double jnx = nx * jn;
          const double jnz = nz * jn;
          if (invMA > 0.0) { A[3] -= jnx * invMA; A[4] -= jnz * invMA; }
          if (invMB > 0.0) { B[3] += jnx * invMB; B[4] += jnz * invMB; }

          // Coulomb tangential friction (shoulder rub / jostling resistance)
          const double tx = -nz;
          const double tz = nx;
          const double vt = rvx * tx + rvz * tz;
          const double jt = clamp_val(-vt / invSum, -jn * muTang, jn * muTang);
          const double jtx = tx * jt;
          const double jtz = tz * jt;
          if (invMA > 0.0) { A[3] -= jtx * invMA; A[4] -= jtz * invMA; }
          if (invMB > 0.0) { B[3] += jtx * invMB; B[4] += jtz * invMB; }

          // Record residual imbalance into slot 13 (scaled gently so crowd shoves feel physical)
          if (it == 0 && A[10] != B[10] && jn > 90.0) {
            const double extraImb = clamp_val((jn - 90.0) / 1400.0, 0.0, 0.08);
            if (invMA > 0.0) A[13] = std::max(A[13], extraImb * (massB / (massA + massB)));
            if (invMB > 0.0) B[13] = std::max(B[13], extraImb * (massA / (massA + massB)));
          }
        }
      }
    }
  }
  return resolvedContacts;
}

// ===========================================================================
// #60. Contextual goalkeeper deflection surprise, angle closure & stability
// ===========================================================================
inline void solve_gk_deflection_reaction(
  double baseReact, double minReact, bool isImposible,
  double deflectAge, double yAtGoal, bool isFutsal,
  double gkX, double gkZ, double carrierX, double carrierZ,
  double goalX, double idealX, double idealZ,
  double fatigue, double nerves,
  double* out5
) noexcept {
  const double rawReact = isImposible
    ? std::max(minReact, baseReact * 0.68)
    : std::max(minReact, baseReact);

  const bool freshDeflect = deflectAge >= 0.0 && deflectAge < 0.30;
  const double surpriseMul = freshDeflect
    ? (1.25 + clamp_val((0.30 - deflectAge) / 0.30, 0.0, 1.0) * 0.15)
    : 1.0;

  const double lowCapBase = yAtGoal < 0.72 ? (isFutsal ? 0.14 : 0.22) : 0.45;
  const double lowShotCap = lowCapBase * surpriseMul;

  // 1v1 bisector angle closure score
  double angleFactor = 0.0;
  if (std::hypot(carrierX - goalX, carrierZ) > 0.05) {
    const double lgx = goalX - carrierX;
    const double lgz = -carrierZ;
    const double lgLen = std::hypot(lgx, lgz);
    const double kgx = gkX - carrierX;
    const double kgz = gkZ - carrierZ;
    const double kgLen = std::hypot(kgx, kgz);
    if (lgLen > 1e-4 && kgLen > 1e-4) {
      const double alignCos = (lgx * kgx + lgz * kgz) / (lgLen * kgLen);
      const double distIdeal = std::hypot(gkX - idealX, gkZ - idealZ);
      const double advance = clamp_val(std::abs(gkX - goalX) / (isFutsal ? 4.2 : 8.0), 0.0, 1.0);
      const double alignScore = clamp_val((alignCos - 0.86) / 0.14, -1.0, 1.0);
      const double posBonus = clamp_val(1.0 - distIdeal / (isFutsal ? 2.8 : 4.5), -0.5, 1.0) * 0.08;
      angleFactor = clamp_val(alignScore * 0.11 + advance * 0.06 + posBonus - 0.04, -0.18, 0.18);
    }
  }

  const double fat = clamp_val(fatigue, 0.0, 1.0);
  const double nrv = clamp_val(nerves, 0.0, 1.0);
  const double stabilityMul = clamp_val(1.0 - nrv * 0.38 - fat * 0.24, 0.42, 1.0);
  const double noiseAmpMul = 1.0 + fat * 0.75 + nrv * 1.15;

  out5[0] = rawReact * surpriseMul;
  out5[1] = surpriseMul;
  out5[2] = lowShotCap;
  out5[3] = angleFactor;
  out5[4] = stabilityMul;
  // Note: noiseAmpMul is computed cleanly in JS/caller using the same formula or out5[4]
  (void)noiseAmpMul;
}

// ===========================================================================
// #61. Hybrid physical-procedural animation impulse & PD reaction offsets
// ===========================================================================
inline void solve_hybrid_anim_impulse(
  double accel, double latDot, double turnRate, double cutForce,
  double impactPulse, double recoilPulse, double moisture, double fatigue,
  double out7[7]
) noexcept {
  const double imp = clamp_val(impactPulse, 0.0, 2.0);
  const double rec = clamp_val(recoilPulse, 0.0, 1.5);
  const double fat = clamp_val(fatigue, 0.0, 1.0);
  const double wet = clamp_val(moisture, 0.0, 1.0);
  const double cut = clamp_val(cutForce, 0.0, 1.5);

  // Braking/acceleration forward pitch + impact stumble + fatigue slump
  const double accLean = clamp_val(accel * 0.011, -0.14, 0.16);
  const double pitchOff = clamp_val(accLean + imp * 0.16 - rec * 0.11 + fat * 0.085, -0.26, 0.34);

  // Centrifugal lateral counter-lean amplified on wet/slippery surfaces
  const double wetSlip = 1.0 + wet * 0.28;
  const double rollOff = clamp_val((-latDot * 0.095 - turnRate * 0.022) * wetSlip + imp * 0.06, -0.28, 0.28);

  // Upper-body recoil twist during hard shots, tackles, or sudden deflection hits
  const double yawOff = clamp_val(rec * 0.18 + turnRate * 0.025 + imp * 0.12, -0.32, 0.32);

  // Brace squat: knees absorb cut forces, heavy impacts, and landing shocks
  const double kneeBrace = clamp_val(cut * 0.16 + imp * 0.22 + (accel < -4.0 ? (-accel - 4.0) * 0.018 : 0.0) + fat * 0.07, 0.0, 0.42);

  // Dynamic arm flare for balance preservation (wide arms when slipping/cutting/hit)
  const double armFlare = clamp_val(cut * 0.22 + imp * 0.30 + wet * cut * 0.14 + rec * 0.16, 0.0, 0.56);

  // Vestibular head stabilization lags slightly behind sudden torso pitch/impact
  const double headLag = clamp_val(-accLean * 0.45 - imp * 0.11 + rec * 0.06 - fat * 0.04, -0.18, 0.18);

  // Hip vertical drop corresponding to brace squat
  const double hipDrop = clamp_val(kneeBrace * 0.11 + imp * 0.03, 0.0, 0.08);

  out7[0] = pitchOff;
  out7[1] = rollOff;
  out7[2] = yawOff;
  out7[3] = kneeBrace;
  out7[4] = armFlare;
  out7[5] = headLag;
  out7[6] = hipDrop;
}

// ===========================================================================
// #62. Advanced swept multi-zone anatomical ball-limb collision & torque
// ===========================================================================
inline int solve_ball_limb_collision_pro(
  double bx0, double by0, double bz0,
  double bx1, double by1, double bz1,
  double bvx, double bvy, double bvz,
  double wx, double wy, double wz,
  double px, double pz, double pvx, double pvz,
  double pRadius, double pHeight, double pMass,
  double pFacing, bool isSlide, double ballR,
  double out11[11]
) noexcept {
  // Swept closest point on segment [b0 -> b1] to player vertical axis (px, pz)
  const double sx = bx1 - bx0;
  const double sz = bz1 - bz0;
  const double segLenSq = sx * sx + sz * sz;
  double tHit = 1.0;
  if (segLenSq > 1e-6) {
    tHit = clamp_val(((px - bx0) * sx + (pz - bz0) * sz) / segLenSq, 0.0, 1.0);
  }
  const double cx = bx0 + sx * tHit;
  const double cy = by0 + (by1 - by0) * tHit;
  const double cz = bz0 + sz * tHit;

  if (cy > pHeight + ballR + 0.06 || cy < 0.0) return 0;

  // Anatomical zone selection & effective capsule radius:
  // 0 = legs/shin/boot, 1 = chest/torso, 2 = shoulder/upper-arm, 3 = head
  int zone = 0;
  double zoneR = pRadius + ballR + (isSlide ? 0.24 : 0.08);
  double rest = isSlide ? 0.56 : 0.52;
  if (cy >= pHeight * 0.86) {
    zone = 3; // head
    zoneR = 0.21 + ballR;
    rest = 0.46;
  } else if (cy >= pHeight * 0.56) {
    const double fx = std::cos(pFacing), fz = std::sin(pFacing);
    const double lat = std::abs((cx - px) * (-fz) + (cz - pz) * fx);
    if (lat > pRadius * 0.62) {
      zone = 2; // shoulder / tucked upper arm
      zoneR = pRadius + ballR + 0.06;
      rest = 0.58;
    } else {
      zone = 1; // chest / cushioned torso
      zoneR = pRadius + ballR + 0.03;
      rest = 0.39;
    }
  }

  const double dx = cx - px;
  const double dz = cz - pz;
  const double dist = std::hypot(dx, dz);
  if (dist > zoneR) return 0;

  const double rvx = bvx - pvx;
  const double rvz = bvz - pvz;
  const double rSpd = std::hypot(rvx, rvz);
  if (rSpd < 1.1) return 0;

  double nx = dist > 1e-4 ? dx / dist : (-rvx / rSpd);
  double nz = dist > 1e-4 ? dz / dist : (-rvz / rSpd);
  double vn = rvx * nx + rvz * nz;
  if (tHit < 0.999 && vn >= -1.1) {
    // Swept shot passed straight through the body centerline: orient normal back against incoming motion
    nx = -rvx / rSpd;
    nz = -rvz / rSpd;
    vn = rvx * nx + rvz * nz;
  }
  if (vn >= -1.1) return 0;

  // Normal rebound impulse scaled by anatomical restitution
  const double jn = -(1.0 + rest) * vn;
  double outVx = bvx + nx * jn + pvx * 0.22;
  double outVz = bvz + nz * jn + pvz * 0.22;
  double outVy = zone == 3
    ? std::max(bvy * 0.45, 2.2 + std::min(3.0, std::abs(vn) * 0.16))
    : zone == 1
      ? std::max(bvy * 0.50, 1.5 + std::min(2.4, std::abs(vn) * 0.10))
      : std::max(bvy * 0.58, 2.5 + std::min(3.6, std::abs(vn) * 0.15));

  // Coupled tangential friction & spin torque ("poisoned deflection")
  const double tx = -nz, tz = nx;
  const double vt = rvx * tx + rvz * tz;
  const double mu = zone == 1 ? 0.36 : 0.28;
  const double jt = clamp_val(-vt * mu, -std::abs(jn) * 0.42, std::abs(jn) * 0.42);
  outVx += tx * jt;
  outVz += tz * jt;

  const double outWy = clamp_val(wy * 0.45 + vt * 0.85, -28.0, 28.0);
  const double outWx = clamp_val(wx * 0.58 - (outVz - bvz) * 0.52, -40.0, 40.0);
  const double outWz = clamp_val(wz * 0.58 + (outVx - bvx) * 0.52, -40.0, 40.0);

  // Real recoil force fed back to the blocking player (0.43kg ball vs player mass)
  const double massSafe = std::max(48.0, pMass);
  const double recoilScale = (0.43 / massSafe) * 14.0;
  const double recoilX = -nx * jn * recoilScale;
  const double recoilZ = -nz * jn * recoilScale;

  out11[0] = px + nx * (zoneR + 0.04);
  out11[1] = pz + nz * (zoneR + 0.04);
  out11[2] = outVx;
  out11[3] = outVy;
  out11[4] = outVz;
  out11[5] = outWx;
  out11[6] = outWy;
  out11[7] = outWz;
  out11[8] = recoilX;
  out11[9] = recoilZ;
  out11[10] = static_cast<double>(zone);
  return 1;
}

// ===========================================================================
// #63. Player biomechanics: COM support polygon, GRF, braking & kick stability
// ===========================================================================
inline void solve_player_biomechanics_pro(
  double vx, double vz, double comLagX, double comLagZ,
  double wantVx, double wantVz, double facing,
  double mass, double agility, double strength, double fatigue,
  double turfGrip, bool hasBall, int prefFootSign, double dt,
  double out7[7]
) noexcept {
  const double spd = std::hypot(vx, vz);
  const double fat = clamp_val(fatigue, 0.0, 1.0);
  const double agi = clamp_val(agility / 100.0, 0.40, 0.99);
  const double str = clamp_val(strength / 100.0, 0.40, 0.99);
  const double grip = clamp_val(turfGrip, 0.45, 1.25);

  // Support polygon margin: how well COM stays inside dynamic stance ellipse
  const double comErr = std::hypot(vx - comLagX, vz - comLagZ);
  const double stanceCap = 0.85 + agi * 0.65 + str * 0.35 - fat * 0.25;
  const double comMargin = clamp_val(1.0 - comErr / std::max(0.45, stanceCap), 0.0, 1.0);

  // Ground reaction force (normalized in body-weights, BW)
  const double safeDt = clamp_val(dt, 0.004, 0.05);
  const double reqAcc = std::hypot(wantVx - vx, wantVz - vz) / std::max(0.08, safeDt * 6.0);
  const double latDir = (spd > 0.3) ? (-(wantVx - vx) * vz + (wantVz - vz) * vx) / spd : 0.0;
  // Subtle dominant-foot pivot asymmetry: pushing off natural side is slightly crisper
  const double footAsym = (prefFootSign * latDir >= 0.0) ? 1.03 : 0.97;
  const double grfBW = clamp_val(1.0 + reqAcc * 0.14 + spd * 0.12 + (1.0 - comMargin) * 0.65, 1.0, 3.8);

  // Effective braking acceleration and minimum stopping distance (v^2 / 2a)
  const double maxBrakeA = (11.5 + agi * 6.5 + str * 2.5) * grip * footAsym * (1.0 - fat * 0.22);
  const double brakeDist = (spd * spd) / (2.0 * std::max(4.0, maxBrakeA));

  // Turn capability factor (used by locomotion and physics-aware AI)
  const double turnCap = clamp_val((0.55 + agi * 0.45) * grip * (0.72 + 0.28 * comMargin) * (1.0 - fat * 0.18), 0.35, 1.25);

  // Kick stability: poor COM margin, extreme sprint speed, or low grip hurt shot precision
  const double speedPen = hasBall ? clamp_val((spd - 6.0) * 0.06, 0.0, 0.22) : 0.0;
  const double kickStability = clamp_val(0.35 + comMargin * 0.55 + agi * 0.15 - fat * 0.16 - speedPen, 0.20, 1.05);

  // Micro-injury / muscle load rate driven by real peak GRF & poor stance stability
  const double loadRate = (grfBW > 2.25 ? (grfBW - 2.25) * 0.022 : 0.0) * (1.35 - comMargin * 0.55) * (1.0 + fat * 0.65) * (1.15 - str * 0.25);

  // Peak braking/turn multiplier for mass-normalized deceleration
  const double brakeMul = clamp_val(0.82 + (1.0 - clamp_val((mass - 60.0) / 38.0, 0.0, 1.0)) * 0.18 + agi * 0.12, 0.78, 1.16);

  (void)facing;
  out7[0] = comMargin;
  out7[1] = grfBW;
  out7[2] = brakeDist;
  out7[3] = turnCap;
  out7[4] = kickStability;
  out7[5] = loadRate;
  out7[6] = brakeMul;
}

// ===========================================================================
// #64. Dynamic anisotropic turf friction (real wear grid + puddles + grain)
// ===========================================================================
inline void eval_dynamic_turf_friction(
  double x, double z, double dirX, double dirZ,
  double cellWear, double moisture, double tempC, double baseGrip,
  bool isIndoor, double out5[5]
) noexcept {
  if (isIndoor) {
    out5[0] = 0.84; // faster clean parquet roll
    out5[1] = 1.04; // reliable court sneaker grip
    out5[2] = 0.0018; // subtle slide carry
    out5[3] = 1.0; // uniform bounce restitution
    out5[4] = 0.0; // zero divot pop
    return;
  }

  const double wear = clamp_val(cellWear, 0.0, 1.0);
  const double wet = clamp_val(moisture, 0.0, 1.0);
  const double dLen = std::hypot(dirX, dirZ);
  const double ux = dLen > 1e-4 ? dirX / dLen : 1.0;
  const double uz = dLen > 1e-4 ? dirZ / dLen : 0.0;

  // Anisotropic mowing stripe grain: alternating bands along X slightly favor along-grain roll
  const int stripe = static_cast<int>(std::floor((x + 52.5) / 5.25));
  const double grainSign = (stripe & 1) ? 1.0 : -1.0;
  const double alongGrain = ux * grainSign; // +1 with nap, -1 against nap
  const double grainMul = 1.0 - alongGrain * 0.032;

  // Rain puddle formation concentrates in worn low spots
  const double puddle = clamp_val(wet * (0.25 + wear * 1.15) - 0.32, 0.0, 1.0);
  const double coldHard = tempC < 4.0 ? clamp_val((4.0 - tempC) / 10.0, 0.0, 1.0) : 0.0;

  // Rolling drag multiplier: wet skids fast, heavy mud/puddles/torn divots slow ball down
  const double rollDragMul = clamp_val(
    grainMul * (1.0 - wet * 0.14 + puddle * 0.38 + wear * 0.16 + coldHard * -0.05),
    0.76, 1.58
  );

  // Cleat traction multiplier: torn/wet ground reduces cut grip sharply
  const double cleatGripMul = clamp_val(
    baseGrip * (1.0 - wear * 0.24 - wet * 0.18 - puddle * 0.20 + coldHard * 0.06),
    0.46, 1.18
  );

  // Skid speed boost on damp sheen (suppressed inside standing puddles)
  const double skidBoost = clamp_val(wet * (1.0 - puddle * 0.85) * 0.0020, 0.0, 0.0024);

  // Bounce restitution modifier: puddles & mud kill bounces; cold firm pitch lively
  const double bounceRestMul = clamp_val(
    1.0 - puddle * 0.28 - wear * 0.09 + coldHard * 0.08,
    0.62, 1.12
  );

  // Divot micro-pop energy when fast ground shots hit heavily worn patches
  const double divotPop = wear > 0.18 ? clamp_val((wear - 0.18) * 0.24 * (1.0 - puddle * 0.5), 0.0, 0.22) : 0.0;
  (void)z;

  out5[0] = rollDragMul;
  out5[1] = cleatGripMul;
  out5[2] = skidBoost;
  out5[3] = bounceRestMul;
  out5[4] = divotPop;
}

// ===========================================================================
// #65. Physics-informed AI decision model (connecting turf/ball/biomech to AI)
// ===========================================================================
inline void eval_physics_ai_decision(
  double passDist, double ballSpd, double rollDragMul,
  double shooterKickStab, double passerComMargin,
  double mateBrakeDist, double defInterceptTime, double ballFlightTime,
  double defTurnCap, double moisture,
  double out4[4]
) noexcept {
  const double drag = clamp_val(rollDragMul, 0.72, 1.65);
  const double wet = clamp_val(moisture, 0.0, 1.0);
  const double flight = std::max(0.08, ballFlightTime);

  // Effective arrival speed ratio: heavy drag on long ground passes stalls the ball before arrival
  const double dragLoss = std::max(0.0, drag - 1.0) * (passDist / 26.0);
  const double wetSkidRisk = wet * clamp_val((ballSpd - 14.0) / 14.0, 0.0, 1.0) * 0.22;
  const double passFeas = clamp_val(1.0 - dragLoss * 0.55 - wetSkidRisk - (1.0 - passerComMargin) * 0.28 - mateBrakeDist * 0.035, 0.15, 1.08);

  // Shot value modifier directly from biomechanical kick stability & stance balance
  const double shotStabMod = clamp_val((shooterKickStab - 0.72) * 0.65, -0.34, 0.22);

  // Interception danger compares defender's actual biomechanical reach window vs ball flight time
  const double effDefTime = defInterceptTime / clamp_val(defTurnCap, 0.40, 1.25);
  const double timeMargin = effDefTime - flight;
  const double interceptRisk = clamp_val(0.5 - timeMargin * 0.95, 0.0, 1.0);

  // Recommended pass weight multiplier so AI physically hits harder on heavy turf / softer on wet skid
  const double weightMul = clamp_val(0.92 + (drag - 1.0) * 0.48 - wet * 0.10, 0.80, 1.32);

  out4[0] = passFeas;
  out4[1] = shotStabMod;
  out4[2] = interceptRisk;
  out4[3] = weightMul;
}

} // namespace fc_physics
