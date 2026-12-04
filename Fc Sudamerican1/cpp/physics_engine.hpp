#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

namespace fc_physics {

struct BallConstants {
  static constexpr double R = 0.11;
  static constexpr double G = 9.81;
  static constexpr double DRAG = 0.0068;
  static constexpr double REST = 0.54;
  static constexpr double BOUNCE_FRICTION = 0.72;
  static constexpr double ROLL_A = 1.25;
  static constexpr double ROLL_K = 0.115;
  static constexpr double MAGNUS = 0.62;
  static constexpr double LIFT = 0.27;
  static constexpr double SPIN_DECAY = 0.44;
  static constexpr double ROLL_CURL = 0.085;
  static constexpr double BOUNCE_SPIN_TRANSFER = 0.24;
};

struct PitchConstants {
  static constexpr double HL = 52.5;
  static constexpr double HW = 34.0;
  static constexpr double GOAL_HW = 3.66;
  static constexpr double GOAL_H = 2.44;
  static constexpr double GOAL_D = 2.2;
  static constexpr double POST_R = 0.06;
};

struct BallState {
  double x = 0.0;
  double y = BallConstants::R;
  double z = 0.0;
  double vx = 0.0;
  double vy = 0.0;
  double vz = 0.0;
  double spinY = 0.0;
  double lift = 0.0;
  int inNet = 0;
  double hit = 0.0;
};

// Surface codes: 0 = soleado/normal, 1 = lluvia, 2 = nieve
inline double step_ball(BallState& s, double dt, int surface,
                        double windX = 0.0, double windZ = 0.0, double airDensity = 1.0,
                        double localRestMul = 1.0, double localDragMul = 1.0, double localRollMul = 1.0) {
  double bounce = 0.0;
  const double baseRollAMul = (surface == 1) ? 0.78 : (surface == 2) ? 1.48 : 1.0;
  const double baseRollKMul = (surface == 1) ? 0.85 : (surface == 2) ? 1.35 : 1.0;
  const double baseRestMul  = (surface == 1) ? 0.92 : (surface == 2) ? 0.78 : 1.0;
  const double baseBFricMul = (surface == 1) ? 1.12 : (surface == 2) ? 0.84 : 1.0;
  const double rollAMul = baseRollAMul * std::clamp(localRollMul, 0.82, 1.75);
  const double rollKMul = baseRollKMul * std::clamp(localRollMul, 0.82, 1.60);
  const double restMul  = baseRestMul * std::clamp(localRestMul, 0.62, 1.08);
  const double bFricMul = baseBFricMul * std::clamp(localDragMul, 0.72, 1.08);
  const double rho = std::clamp(airDensity, 0.72, 1.18);
  const double R = BallConstants::R;

  if (s.y <= R + 1e-4 && s.vy == 0.0) {
    const double hs = std::hypot(s.vx, s.vz);
    if (hs > 1e-3) {
      const double nh = std::max(0.0, hs - (BallConstants::ROLL_A * rollAMul + BallConstants::ROLL_K * rollKMul * hs) * dt);
      const double k = nh / hs;
      s.vx *= k;
      s.vz *= k;
      // Continuous Magnus-like turf spin curl while rolling
      const double curl = s.spinY * BallConstants::ROLL_CURL * dt;
      if (std::abs(curl) > 1e-9) {
        const double cs = std::cos(curl), sn = std::sin(curl);
        const double rx = s.vx * cs - s.vz * sn;
        s.vz = s.vx * sn + s.vz * cs;
        s.vx = rx;
      }
    } else {
      s.vx = 0.0;
      s.vz = 0.0;
    }
    // Slight wind drift only on exposed turf when wind is significant
    if (hs > 0.25 && (windX != 0.0 || windZ != 0.0)) {
      s.vx += windX * 0.035 * dt;
      s.vz += windZ * 0.035 * dt;
    }
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.y = R;
    s.spinY *= std::exp(-2.8 * dt);
    s.lift = 0.0;
  } else {
    const double rvx = s.vx - windX;
    const double rvy = s.vy;
    const double rvz = s.vz - windZ;
    const double rsp = std::sqrt(rvx * rvx + rvy * rvy + rvz * rvz);
    const double reynolds = 1.0 + std::min(0.12, rsp * 0.0025);
    const double drag = BallConstants::DRAG * rho * reynolds * rsp;
    const double rhs = std::hypot(rvx, rvz);

    // Continuous 3D Magnus force proportional to relative air velocity (omega x v_rel)
    const double magnusScale = BallConstants::MAGNUS * rho * (1.0 + std::min(0.28, rsp * 0.008));
    const double ax = -drag * rvx - rvz * s.spinY * magnusScale;
    const double az = -drag * rvz + rvx * s.spinY * magnusScale;
    const double ay = -drag * rvy - BallConstants::G + s.lift * BallConstants::LIFT * rho * rhs;

    s.vx += ax * dt;
    s.vy += ay * dt;
    s.vz += az * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;

    const double d = std::exp(-BallConstants::SPIN_DECAY * dt);
    s.spinY *= d;
    s.lift *= d;

    if (s.y <= R) {
      s.y = R;
      if (s.vy < 0.0) {
        if (s.vy > -1.3) {
          s.vy = 0.0;
        } else {
          bounce = -s.vy;
          s.vy = -s.vy * BallConstants::REST * restMul;
          const double fric = std::min(0.95, BallConstants::BOUNCE_FRICTION * bFricMul);
          s.vx *= fric;
          s.vz *= fric;

          // Spin-ground coupling on bounce: sidespin & topspin slightly kick trajectory on impact
          const double hsPost = std::hypot(s.vx, s.vz);
          if (hsPost > 0.5 && std::abs(s.spinY) > 0.05) {
            const double nx = -s.vz / hsPost;
            const double nz = s.vx / hsPost;
            const double kick = s.spinY * BallConstants::BOUNCE_SPIN_TRANSFER * std::min(1.6, bounce * 0.22);
            s.vx += nx * kick;
            s.vz += nz * kick;
          }
          if (hsPost > 0.5 && std::abs(s.lift) > 0.03) {
            const double forwardKick = 1.0 - std::clamp(s.lift * 0.14, -0.1, 0.1);
            s.vx *= forwardKick;
            s.vz *= forwardKick;
          }
          s.spinY *= 0.56;
          s.lift *= 0.34;
        }
      }
    }
  }
  return bounce;
}

inline int collide_goal(BallState& b, double px, double py, double pz) {
  int ev = 0;
  const double HL = PitchConstants::HL;
  const double GOAL_HW = PitchConstants::GOAL_HW;
  const double GOAL_H = PitchConstants::GOAL_H;
  const double GOAL_D = PitchConstants::GOAL_D;
  const double POST_R = PitchConstants::POST_R;
  const double R = BallConstants::R;

  const double s = b.x >= 0.0 ? 1.0 : -1.0;
  const double gx = s * HL;
  if (std::abs(b.x - gx) > 4.0 || std::abs(b.z) > GOAL_HW + 3.0) return 0;
  const double minD = R + POST_R;

  // Goal posts: damp prior Magnus spin and impart tangential impact spin
  if (b.y < GOAL_H + POST_R) {
    for (int k = -1; k <= 1; k += 2) {
      const double dx = b.x - gx;
      const double dz = b.z - k * GOAL_HW;
      const double d = std::hypot(dx, dz);
      if (d < minD && d > 1e-6) {
        const double nx = dx / d, nz = dz / d;
        const double vn = b.vx * nx + b.vz * nz;
        if (vn < 0.0) {
          const double vt = b.vx * (-nz) + b.vz * nx;
          b.vx -= 1.65 * vn * nx;
          b.vz -= 1.65 * vn * nz;
          b.spinY = b.spinY * 0.34 + std::clamp(vt * 0.042, -0.45, 0.45);
          b.lift *= 0.25;
          b.hit = -vn;
          ev = 1;
        }
        b.x = gx + nx * minD;
        b.z = k * GOAL_HW + nz * minD;
      }
    }
  }

  // Crossbar: damp spin and transfer tangential strike into lift
  if (std::abs(b.z) < GOAL_HW + POST_R) {
    const double dx = b.x - gx;
    const double dy = b.y - GOAL_H;
    const double d = std::hypot(dx, dy);
    if (d < minD && d > 1e-6) {
      const double nx = dx / d, ny = dy / d;
      const double vn = b.vx * nx + b.vy * ny;
      if (vn < 0.0) {
        const double vt = b.vx * (-ny) + b.vy * nx;
        b.vx -= 1.65 * vn * nx;
        b.vy -= 1.65 * vn * ny;
        b.spinY *= 0.38;
        b.lift = b.lift * 0.22 + std::clamp(-vt * 0.028, -0.32, 0.32);
        b.hit = -vn;
        ev = 2;
      }
      b.x = gx + nx * minD;
      b.y = GOAL_H + ny * minD;
    }
  }

  // Net
  const double depth = s * (b.x - gx);
  const double pdepth = s * (px - gx);
  const int si = static_cast<int>(s);
  if (b.inNet == si) {
    if (depth > GOAL_D - R) {
      b.x = gx + s * (GOAL_D - R);
      if (s * b.vx > 0.0) {
        b.hit = std::abs(b.vx);
        b.vx *= -0.08;
        b.vy *= 0.4;
        b.vz *= 0.3;
        ev = 3;
      }
    }
    if (std::abs(b.z) > GOAL_HW - R) {
      const double k = b.z > 0.0 ? 1.0 : -1.0;
      b.z = k * (GOAL_HW - R);
      if (b.vz * k > 0.0) {
        b.hit = std::abs(b.vz);
        b.vz *= -0.08;
        b.vx *= 0.3;
        ev = 3;
      }
    }
    if (b.y > GOAL_H - R) {
      b.y = GOAL_H - R;
      if (b.vy > 0.0) {
        b.hit = std::abs(b.vy);
        b.vy *= -0.08;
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

// Step multiple substeps including pitch fence bounces and goal collision.
// stateBuf: [x, y, z, vx, vy, vz, spinY, lift, inNet, hit, goalEv, maxBounce]
inline void step_ball_substeps(double* buf, int nSub, double dt, int surface, double limX, double limZ,
                               double windX = 0.0, double windZ = 0.0, double airDensity = 1.0,
                               double localRestMul = 1.0, double localDragMul = 1.0, double localRollMul = 1.0) {
  BallState s;
  s.x = buf[0]; s.y = buf[1]; s.z = buf[2];
  s.vx = buf[3]; s.vy = buf[4]; s.vz = buf[5];
  s.spinY = buf[6]; s.lift = buf[7];
  s.inNet = static_cast<int>(buf[8]);
  s.hit = 0.0;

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
      s.vx *= -0.42;
      s.vz *= 0.88;
      s.spinY = s.spinY * 0.30 + std::clamp(sgn * s.vz * 0.03, -0.35, 0.35);
      s.lift *= 0.25;
    }
    if (std::abs(s.z) > limZ && s.y < 1.1) {
      const double sgn = s.z >= 0.0 ? 1.0 : -1.0;
      s.z = sgn * limZ;
      s.vz *= -0.42;
      s.vx *= 0.88;
      s.spinY = s.spinY * 0.30 - std::clamp(sgn * s.vx * 0.03, -0.35, 0.35);
      s.lift *= 0.25;
    }
  }

  buf[0] = s.x; buf[1] = s.y; buf[2] = s.z;
  buf[3] = s.vx; buf[4] = s.vy; buf[5] = s.vz;
  buf[6] = s.spinY; buf[7] = s.lift;
  buf[8] = static_cast<double>(s.inNet);
  buf[9] = maxHit;
  buf[10] = static_cast<double>(lastEv);
  buf[11] = maxBounce;
}

// Physical ball reception & cushion rebound:
// Computes 3D relative velocity at touch and outputs realistic cushion bounce instead of gluing.
// inParams: [bx, by, bz, bvx, bvy, bvz, spinY, pvx, pvz, controlStat, receiveAngle, diff, firstTouchKnock, enemyShot, aerial]
// outRes:   [nvx, nvy, nvz, nspinY, bounceDur, looseBallFlag, relSpeed, touchDist]
inline void compute_reception(const double* in, double* out) {
  const double by = in[1];
  const double bvx = in[3], bvy = in[4], bvz = in[5];
  const double spinY = in[6];
  const double pvx = in[7], pvz = in[8];
  const double controlStat = std::clamp(in[9], 20.0, 99.0);
  const double receiveAngle = in[10];
  const double diff = in[11];
  const bool firstTouchKnock = in[12] > 0.5;
  const bool enemyShot = in[13] > 0.5;

  const double rvx = bvx - pvx;
  const double rvy = bvy;
  const double rvz = bvz - pvz;
  const double relSpeed = std::sqrt(rvx * rvx + rvy * rvy + rvz * rvz);

  const double cNorm = controlStat / 100.0; // e.g., 0.80 for control=80
  const double dirX = std::cos(receiveAngle);
  const double dirZ = std::sin(receiveAngle);

  // Cushion absorption factor: higher control absorbs more relative kinetic energy cleanly.
  // 80 control absorbs ~82% of harsh bounce; 55 control leaves noticeable rebound.
  const double cushion = std::clamp(0.42 + cNorm * 0.44 - std::max(0.0, diff) * 0.14 - (enemyShot ? 0.22 : 0.0), 0.15, 0.90);
  const double reboundCoeff = 1.0 - cushion;

  double nvx, nvy, nvz, nspin, bounceDur, looseFlag, touchDist;

  if (firstTouchKnock) {
    // Deliberate oriented knock-on into stride
    const double knockSp = std::min(9.6, std::hypot(pvx, pvz) * 1.15 + 1.8 + cNorm * 0.9);
    nvx = dirX * knockSp + rvx * reboundCoeff * 0.22;
    nvz = dirZ * knockSp + rvz * reboundCoeff * 0.22;
    nvy = by > 0.42 ? std::clamp(std::abs(bvy) * 0.2 + 0.45, 0.0, 1.4) : 0.0;
    nspin = spinY * 0.25;
    bounceDur = std::clamp(0.14 + (1.0 - cNorm) * 0.10, 0.11, 0.26);
    looseFlag = 0.0;
    touchDist = 0.58;
  } else if (diff < 1.0) {
    // Clean or slightly heavy controlled reception:
    // Combine oriented cushion velocity in receiveAngle + residual relative-velocity bounce.
    const double horizRel = std::hypot(rvx, rvz);
    // Rebound impulse proportional to relative speed and (1 - control)
    const double bounceMag = horizRel * reboundCoeff * (0.48 + (by > 0.45 ? 0.16 : 0.0));
    // Redirect residual momentum slightly along player's oriented touch
    const double orientSpeed = std::hypot(pvx, pvz) * (0.85 + cNorm * 0.18) + std::min(2.6, horizRel * 0.24 * cNorm);

    const double relNx = horizRel > 1e-4 ? (rvx / horizRel) : dirX;
    const double relNz = horizRel > 1e-4 ? (rvz / horizRel) : dirZ;

    // Oriented control blends raw relative deflection toward intended touch angle based on control stat
    const double blend = std::clamp(0.35 + cNorm * 0.55, 0.25, 0.92);
    nvx = dirX * orientSpeed + ((relNx * (1.0 - blend) + dirX * blend) * bounceMag);
    nvz = dirZ * orientSpeed + ((relNz * (1.0 - blend) + dirZ * blend) * bounceMag);

    // Small physical vertical hop if ball arrived fast or bouncing/aerial
    const double impactY = std::abs(bvy);
    if (by > 0.36 || impactY > 2.2 || (relSpeed > 9.0 && cNorm < 0.86)) {
      nvy = std::clamp(impactY * reboundCoeff * 0.48 + (relSpeed * reboundCoeff * 0.14), 0.35, 2.35);
    } else {
      nvy = 0.0;
    }

    nspin = spinY * 0.28;
    // Physical cushion time where Ball runs real physics instead of sticking to foot
    bounceDur = std::clamp(0.06 + (relSpeed * (1.15 - cNorm)) * 0.016 + (nvy > 0.2 ? 0.07 : 0.0), 0.06, 0.34);
    looseFlag = (relSpeed > 19.0 && cNorm < 0.72) ? 1.0 : 0.0;
    touchDist = std::clamp(0.28 + bounceMag * 0.14, 0.26, 0.95);
  } else {
    // Bad first touch / deflection / shot block: heavy physical rebound
    const double k = std::clamp((diff - 1.0) * 0.48 + 0.18 + (1.0 - cNorm) * 0.14, 0.18, 0.62);
    const double horizRel = std::hypot(rvx, rvz);
    const double rnx = horizRel > 1e-4 ? (-rvx / horizRel) : -dirX;
    const double rnz = horizRel > 1e-4 ? (-rvz / horizRel) : -dirZ;
    const double deflectSp = relSpeed * k;
    nvx = pvx * 0.45 + rnx * deflectSp;
    nvz = pvz * 0.45 + rnz * deflectSp;
    nvy = std::clamp(std::abs(bvy) * (0.28 + (1.0 - cNorm) * 0.18) + (by > 0.45 ? 0.75 : 0.15), 0.0, 3.2);
    nspin = spinY * 0.2;
    bounceDur = 0.0;
    looseFlag = 1.0;
    touchDist = 0.55;
  }

  out[0] = nvx;
  out[1] = nvy;
  out[2] = nvz;
  out[3] = nspin;
  out[4] = bounceDur;
  out[5] = looseFlag;
  out[6] = relSpeed;
  out[7] = touchDist;
}

// Capsule / cylinder physical collision solver for N players.
// Stride = 16 floats per player in pBuf:
//  0:x, 1:y, 2:z, 3:vx, 4:vz, 5:radius, 6:height, 7:mass,
//  8:strength, 9:fixedOrDown, 10:teamSide, 11:hasBall, 12:shielding,
//  13:outImbalanceT, 14:outImbalanceVx, 15:outImbalanceVz
// Returns number of significant rival collisions in outPairs [i, j, impactSpeed, ballSpillFlag, ...] up to maxPairs.
inline int resolve_player_collisions(double* pBuf, int count, double* outPairs, int maxPairs) {
  constexpr int S = 16;
  int pairCount = 0;

  for (int i = 0; i < count; ++i) {
    double* a = pBuf + i * S;
    a[13] = 0.0;
    a[14] = 0.0;
    a[15] = 0.0;
  }

  for (int i = 0; i < count; ++i) {
    double* a = pBuf + i * S;
    const double xA = a[0], yA = a[1], zA = a[2];
    const double rA = a[5], hA = a[6], mA = std::max(45.0, a[7]);
    const bool fixA = a[9] > 0.5;

    for (int j = i + 1; j < count; ++j) {
      double* b = pBuf + j * S;
      const double xB = b[0], yB = b[1], zB = b[2];
      const double rB = b[5], hB = b[6], mB = std::max(45.0, b[7]);
      const bool fixB = b[9] > 0.5;

      // Vertical cylinder/capsule overlap test
      if (yA > yB + hB || yB > yA + hA) continue;

      const double dx = xB - xA;
      const double dz = zB - zA;
      const double rSum = rA + rB;
      const double d2 = dx * dx + dz * dz;
      if (d2 >= rSum * rSum || d2 < 1e-8) continue;

      const double d = std::sqrt(d2);
      const double nx = dx / d;
      const double nz = dz / d;
      const double pen = rSum - d;

      const double invA = fixA ? 0.0 : (1.0 / mA);
      const double invB = fixB ? 0.0 : (1.0 / mB);
      const double invSum = invA + invB;
      if (invSum <= 0.0) continue;

      // 1. Positional separation weighted by inverse mass (heavier bodies budge less)
      const double sepBiasA = invA / invSum;
      const double sepBiasB = invB / invSum;
      a[0] -= nx * pen * sepBiasA;
      a[2] -= nz * pen * sepBiasA;
      b[0] += nx * pen * sepBiasB;
      b[2] += nz * pen * sepBiasB;

      // 2. Momentum-conserving normal + tangential shoulder-rub impulse
      const double rvx = b[3] - a[3];
      const double rvz = b[4] - a[4];
      const double vn = rvx * nx + rvz * nz;

      if (vn < 0.0) {
        const bool rivals = static_cast<int>(a[10]) != static_cast<int>(b[10]);
        const double rest = rivals ? 0.34 : 0.18;
        const double jNorm = -(1.0 + rest) * vn / invSum;

        // Apply normal impulse
        a[3] -= jNorm * invA * nx;
        a[4] -= jNorm * invA * nz;
        b[3] += jNorm * invB * nx;
        b[4] += jNorm * invB * nz;

        // Tangential deflection/shoulder rub (prevents dead-stop sticking on frontal/oblique clashes)
        const double tx = -nz, tz = nx;
        const double vt = rvx * tx + rvz * tz;
        const double mu = rivals ? 0.18 : 0.12;
        double jTan = -vt / invSum;
        const double maxTan = jNorm * mu;
        jTan = std::clamp(jTan, -maxTan, maxTan);

        a[3] -= jTan * invA * tx;
        a[4] -= jTan * invA * tz;
        b[3] += jTan * invB * tx;
        b[4] += jTan * invB * tz;

        // Extra slight lateral glancing deflection on near-head-on rival bumps so bodies roll off shoulders
        if (rivals && -vn > 1.6 && std::abs(vt) < 1.2) {
          const double glanceSign = (vt >= 0.0 ? 1.0 : -1.0);
          const double glance = std::min(1.1, (-vn - 1.2) * 0.24) * glanceSign;
          a[3] -= tx * glance * sepBiasA;
          a[4] -= tz * glance * sepBiasA;
          b[3] += tx * glance * sepBiasB;
          b[4] += tz * glance * sepBiasB;
        }

        // 3. Physical disequilibrium / stumble & shoulder-charge momentum transfer
        if (rivals && !fixA && !fixB && -vn > 1.05) {
          const double momA = std::max(0.0, a[3] * nx + a[4] * nz) * mA;
          const double momB = std::max(0.0, -(b[3] * nx + b[4] * nz)) * mB;
          const double strA = std::max(30.0, a[8]) * (a[12] > 0.5 ? 1.24 : 1.0) * (mA / 78.0) + momA * 0.065;
          const double strB = std::max(30.0, b[8]) * (b[12] > 0.5 ? 1.24 : 1.0) * (mB / 78.0) + momB * 0.065;
          const double impact = -vn;

          const double ratioA = std::clamp(strB / (strA + strB), 0.16, 0.84);
          const double ratioB = 1.0 - ratioA;

          const double imbA = std::clamp((impact - 1.0) * 0.105 * ratioA, 0.0, 0.48);
          const double imbB = std::clamp((impact - 1.0) * 0.105 * ratioB, 0.0, 0.48);

          if (imbA > 0.05) {
            a[13] = std::max(a[13], imbA);
            a[14] -= nx * impact * ratioA * 0.52;
            a[15] -= nz * impact * ratioA * 0.52;
          }
          if (imbB > 0.05) {
            b[13] = std::max(b[13], imbB);
            b[14] += nx * impact * ratioB * 0.52;
            b[15] += nz * impact * ratioB * 0.52;
          }

          // Clean shoulder-charge shove on weaker/slower target if momentum dominates clearly
          double spillFlag = 0.0;
          if (a[11] > 0.5 && imbA > 0.27 && ratioA > 0.53 && impact > 3.9) spillFlag = 1.0;
          else if (b[11] > 0.5 && imbB > 0.27 && ratioB > 0.53 && impact > 3.9) spillFlag = 2.0;

          if (pairCount < maxPairs && impact > 2.2) {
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
                               float* outX, float* outY, float* outZ) {
  BallState s;
  s.x = bIn[0]; s.y = bIn[1]; s.z = bIn[2];
  s.vx = bIn[3]; s.vy = bIn[4]; s.vz = bIn[5];
  s.spinY = bIn[6]; s.lift = bIn[7];
  const double h = predDt / std::max(1, sub);
  for (int i = 0; i < nPts; ++i) {
    outX[i] = static_cast<float>(s.x);
    outY[i] = static_cast<float>(s.y);
    outZ[i] = static_cast<float>(s.z);
    for (int k = 0; k < sub; ++k) step_ball(s, h, 0);
  }
}

} // namespace fc_physics
