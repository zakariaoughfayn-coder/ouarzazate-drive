import type { SurfaceType, TransmissionMode } from '../shared/types';
import { WORLD_HALF_SIZE, type VehicleSpec } from './constants';
import {
  type BoxCollider,
  type PhysicsColliders,
  type WallSegmentCollider,
  type WorldCollider,
} from './terrain';
import { sampleActiveGroundHeight, sampleActiveSurfaceType } from './mapContext';

export interface DrivingInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steerLeft: number; // 0..1
  steerRight: number; // 0..1
  handbrake: boolean;
  shiftUpRequested: boolean;
  shiftDownRequested: boolean;
}

export interface PhysicsState {
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 faces -Z
  vx: number;
  vz: number;
  speedMs: number;
  speedKmh: number;
  steerAngle: number; // -1..1
  wheelSpin: number;
  pitch: number;
  roll: number;
  pitchVel: number;
  rollVel: number;
  gear: number; // -1 reverse, 0 neutral, 1..6
  rpm: number;
  absActive: boolean;
  driftIntensity: number; // 0..1
  surface: SurfaceType;
  surfaceRearLeft: SurfaceType;
  surfaceRearRight: SurfaceType;
  odometerKm: number;
  fuel: number; // 0..100
  shiftCooldown: number;
  justShifted: boolean;
  groundNormalPitch: number;
  groundNormalRoll: number;
  lastImpactIntensity: number; // 0..1 solid wall/building hit impulse for jolt feedback
}

export function createInitialPhysicsState(
  spec: VehicleSpec,
  x = 54.9,
  z = -83.2,
  heading = 0.11
): PhysicsState {
  const y = sampleActiveGroundHeight(x, z);
  return {
    x,
    y,
    z,
    heading,
    vx: 0,
    vz: 0,
    speedMs: 0,
    speedKmh: 0,
    steerAngle: 0,
    wheelSpin: 0,
    pitch: 0,
    roll: 0,
    pitchVel: 0,
    rollVel: 0,
    gear: 1,
    rpm: spec.idleRpm,
    absActive: false,
    driftIntensity: 0,
    surface: sampleActiveSurfaceType(x, z),
    surfaceRearLeft: 'piste',
    surfaceRearRight: 'piste',
    odometerKm: 124.8,
    fuel: 94,
    shiftCooldown: 0,
    justShifted: false,
    groundNormalPitch: 0,
    groundNormalRoll: 0,
    lastImpactIntensity: 0,
  };
}

function applyImpactImpulse(
  state: PhysicsState,
  nx: number,
  nz: number
): void {
  const vn = state.vx * nx + state.vz * nz;
  if (vn < 0) {
    const impactSpeed = -vn;
    // Slight realistic elastic rebound on firm collision, hard stop against wall normal
    const bounce = impactSpeed > 2.8 ? 0.24 : 0.0;
    state.vx -= (1 + bounce) * vn * nx;
    state.vz -= (1 + bounce) * vn * nz;
    // Tangential wall-scrape friction
    const tx = -nz;
    const tz = nx;
    const vt = state.vx * tx + state.vz * tz;
    state.vx = state.vx - vt * tx + vt * 0.62 * tx;
    state.vz = state.vz - vt * tz + vt * 0.62 * tz;
    if (impactSpeed > 1.2) {
      const intensity = Math.min(1, impactSpeed / 14);
      if (intensity > state.lastImpactIntensity) {
        state.lastImpactIntensity = intensity;
      }
      // Realistic chassis pitch knock on frontal bump
      state.pitchVel += intensity * 0.85;
    }
  }
}

function resolveCircle(
  state: PhysicsState,
  px: number,
  pz: number,
  pr: number,
  c: WorldCollider
): boolean {
  const dx = px - c.x;
  const dz = pz - c.z;
  const minDist = c.radius + pr;
  const dSq = dx * dx + dz * dz;
  if (dSq >= minDist * minDist) return false;
  let nx = 0;
  let nz = 1;
  let dist = Math.sqrt(dSq);
  if (dist > 1e-4) {
    nx = dx / dist;
    nz = dz / dist;
  } else {
    dist = 0;
  }
  const push = minDist - dist;
  state.x += nx * push;
  state.z += nz * push;
  applyImpactImpulse(state, nx, nz);
  return true;
}

/** Exact oriented-box vs. circle collision matching rotated Three.js Mesh rotation.y */
function resolveOBB(
  state: PhysicsState,
  px: number,
  pz: number,
  pr: number,
  b: BoxCollider
): boolean {
  // Inverse Three.js rotateY(rotY):
  // World offset -> local box coords:
  // cos = Math.cos(b.rotY), sin = Math.sin(b.rotY)
  // Three.js rotation around +Y maps local (u, v) to world (u*cos + v*sin, -u*sin + v*cos)
  // Inverse maps world (dx, dz) to local (dx*cos - dz*sin, dx*sin + dz*cos)
  const dx = px - b.cx;
  const dz = pz - b.cz;
  const maxReach = b.hx + b.hz + pr + 0.5;
  if (Math.abs(dx) > maxReach || Math.abs(dz) > maxReach) return false;

  const cos = Math.cos(b.rotY);
  const sin = Math.sin(b.rotY);
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const cx = Math.max(-b.hx, Math.min(b.hx, lx));
  const cz = Math.max(-b.hz, Math.min(b.hz, lz));
  const diffX = lx - cx;
  const diffZ = lz - cz;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= pr * pr) return false;

  let lnx = 0;
  let lnz = 0;
  let push = 0;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    lnx = diffX / dist;
    lnz = diffZ / dist;
    push = pr - dist;
  } else {
    // Point is strictly inside box — push out through nearest face!
    const penX = b.hx - Math.abs(lx);
    const penZ = b.hz - Math.abs(lz);
    if (penX < penZ) {
      lnx = lx >= 0 ? 1 : -1;
      push = penX + pr;
    } else {
      lnz = lz >= 0 ? 1 : -1;
      push = penZ + pr;
    }
  }

  // Rotate local normal back to world frame
  const wnx = lnx * cos + lnz * sin;
  const wnz = -lnx * sin + lnz * cos;
  state.x += wnx * push;
  state.z += wnz * push;
  applyImpactImpulse(state, wnx, wnz);
  return true;
}

/** Exact thick wall segment (capsule) collision — impossible to clip through thin fences/enclosure walls */
function resolveWall(
  state: PhysicsState,
  px: number,
  pz: number,
  pr: number,
  w: WallSegmentCollider
): boolean {
  const vx = w.bx - w.ax;
  const vz = w.bz - w.az;
  const lenSq = vx * vx + vz * vz;
  let t = 0;
  if (lenSq > 1e-6) {
    t = Math.max(0, Math.min(1, ((px - w.ax) * vx + (pz - w.az) * vz) / lenSq));
  }
  const cx = w.ax + vx * t;
  const cz = w.az + vz * t;
  const dx = px - cx;
  const dz = pz - cz;
  const minDist = w.halfThick + pr;
  const dSq = dx * dx + dz * dz;
  if (dSq >= minDist * minDist) return false;

  let nx = 0;
  let nz = 1;
  let dist = Math.sqrt(dSq);
  if (dist > 1e-4) {
    nx = dx / dist;
    nz = dz / dist;
  } else {
    // Fallback perpendicular to wall
    const wLen = Math.max(1e-4, Math.sqrt(lenSq));
    nx = -vz / wLen;
    nz = vx / wLen;
    dist = 0;
  }
  const push = minDist - dist;
  state.x += nx * push;
  state.z += nz * push;
  applyImpactImpulse(state, nx, nz);
  return true;
}

function resolveCarCollisions(
  state: PhysicsState,
  spec: VehicleSpec,
  colliders: PhysicsColliders
): void {
  const hullRadius = Math.max(0.75, spec.width * 0.46);
  const axleOff = Math.max(0.6, spec.length * 0.26);
  const fwdX = -Math.sin(state.heading);
  const fwdZ = -Math.cos(state.heading);

  // 3 solver iterations ensure tight wall corners & narrow alleys never let the car slip through
  for (let iter = 0; iter < 3; iter++) {
    let anyHit = false;
    // Test 3 hull spheres along vehicle length (rear bumper, center, front bumper)
    const hullOffsets = [0, axleOff, -axleOff];
    for (let h = 0; h < hullOffsets.length; h++) {
      const off = hullOffsets[h];
      const px = state.x + fwdX * off;
      const pz = state.z + fwdZ * off;

      for (let i = 0; i < colliders.boxes.length; i++) {
        if (resolveOBB(state, px, pz, hullRadius, colliders.boxes[i])) anyHit = true;
      }
      for (let i = 0; i < colliders.walls.length; i++) {
        if (resolveWall(state, px, pz, hullRadius, colliders.walls[i])) anyHit = true;
      }
      for (let i = 0; i < colliders.circles.length; i++) {
        if (resolveCircle(state, px, pz, hullRadius, colliders.circles[i])) anyHit = true;
      }
    }
    if (!anyHit) break;
  }
}

export function stepVehiclePhysics(
  state: PhysicsState,
  spec: VehicleSpec,
  input: DrivingInput,
  transmission: TransmissionMode,
  colliders: PhysicsColliders,
  dtRaw: number
): void {
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  state.justShifted = false;
  state.lastImpactIntensity = Math.max(0, state.lastImpactIntensity - dt * 5);
  if (state.shiftCooldown > 0) state.shiftCooldown -= dt;

  const fwdX = -Math.sin(state.heading);
  const fwdZ = -Math.cos(state.heading);
  const rightX = Math.cos(state.heading);
  const rightZ = -Math.sin(state.heading);

  let forwardSpeed = state.vx * fwdX + state.vz * fwdZ;
  let lateralSpeed = state.vx * rightX + state.vz * rightZ;

  const surface = sampleActiveSurfaceType(state.x, state.z);
  state.surface = surface;
  state.surfaceRearLeft = sampleActiveSurfaceType(
    state.x - rightX * 0.8 + fwdX * -1.3,
    state.z - rightZ * 0.8 + fwdZ * -1.3
  );
  state.surfaceRearRight = sampleActiveSurfaceType(
    state.x + rightX * 0.8 + fwdX * -1.3,
    state.z + rightZ * 0.8 + fwdZ * -1.3
  );

  const grip =
    surface === 'asphalt' || surface === 'bridge'
      ? spec.gripAsphalt
      : surface === 'piste'
      ? spec.gripPiste
      : surface === 'rock'
      ? spec.gripPiste * 0.9
      : surface === 'water'
      ? spec.gripSand * 0.72
      : spec.gripSand;

  const rollingResist =
    surface === 'asphalt' || surface === 'bridge'
      ? 0.24
      : surface === 'piste'
      ? 0.5
      : surface === 'water'
      ? 1.65
      : 0.76;

  // Steering input with realistic speed-sensitive damping
  const targetSteer = input.steerRight - input.steerLeft;
  const speedRatio = Math.min(1, Math.abs(forwardSpeed) / 42);
  const steerSensitivity = 1 - speedRatio * 0.42;
  const steerRate = targetSteer === 0 ? 7.5 : 5.2;
  state.steerAngle += (targetSteer * steerSensitivity - state.steerAngle) * Math.min(1, steerRate * dt);

  // Manual gear shifting
  if (input.shiftUpRequested && state.shiftCooldown <= 0 && state.gear < 6) {
    state.gear += 1;
    state.shiftCooldown = 0.22;
    state.justShifted = true;
  } else if (input.shiftDownRequested && state.shiftCooldown <= 0 && state.gear > -1) {
    state.gear -= 1;
    state.shiftCooldown = 0.22;
    state.justShifted = true;
  }

  let effectiveThrottle = input.throttle;
  let effectiveBrake = input.brake;

  if (transmission === 'auto') {
    if (input.brake > 0.1 && forwardSpeed < 0.8 && input.throttle < 0.1) {
      if (state.gear !== -1) {
        state.gear = -1;
        state.justShifted = true;
      }
      effectiveThrottle = input.brake;
      effectiveBrake = 0;
    } else if (input.throttle > 0.1 && forwardSpeed > -1.0 && state.gear === -1) {
      state.gear = 1;
      state.justShifted = true;
    } else if (state.gear >= 1 && state.shiftCooldown <= 0) {
      const upshiftRpm = spec.redlineRpm * 0.88;
      const downshiftRpm = spec.redlineRpm * 0.36;
      if (state.rpm > upshiftRpm && state.gear < 6 && input.throttle > 0.2) {
        state.gear += 1;
        state.shiftCooldown = 0.36;
        state.justShifted = true;
      } else if (state.rpm < downshiftRpm && state.gear > 1) {
        state.gear -= 1;
        state.shiftCooldown = 0.36;
        state.justShifted = true;
      }
    }
  } else if (state.gear === -1) {
    effectiveThrottle = input.throttle;
  }

  const maxSpeedMs = spec.maxSpeedKmh / 3.6;
  const gearRatio =
    state.gear === -1
      ? spec.reverseRatio
      : state.gear === 0
      ? 0
      : spec.gearRatios[Math.min(5, Math.max(0, state.gear - 1))];

  const speedFromWheelRpm = Math.abs(forwardSpeed) * gearRatio * 108;
  const targetRpm =
    state.gear === 0
      ? spec.idleRpm + effectiveThrottle * (spec.redlineRpm - spec.idleRpm) * 0.82
      : Math.max(
          spec.idleRpm + effectiveThrottle * 480,
          Math.min(spec.maxRpm, spec.idleRpm + speedFromWheelRpm)
        );

  state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * 11);

  let accel = 0;
  if (state.gear > 0 && effectiveThrottle > 0) {
    const rpmNorm = state.rpm / spec.redlineRpm;
    const torqueCurve = 0.68 + 0.38 * Math.sin(Math.min(1, rpmNorm) * Math.PI * 0.88);
    accel += effectiveThrottle * spec.enginePower * torqueCurve * gearRatio * 4.4;
    if (forwardSpeed > maxSpeedMs) accel = 0;
  } else if (state.gear === -1 && effectiveThrottle > 0) {
    if (forwardSpeed > -maxSpeedMs * 0.28) {
      accel -= effectiveThrottle * spec.enginePower * 6.8;
    }
  }

  state.absActive = false;
  if (effectiveBrake > 0.05) {
    let brakeMag = effectiveBrake * spec.brakeForce * 16.5 * Math.min(1.08, grip);
    const lockThreshold = 14.0 * grip;
    if (brakeMag > lockThreshold && Math.abs(forwardSpeed) > 3.5) {
      state.absActive = true;
      brakeMag = lockThreshold * (0.78 + 0.22 * Math.sin(performance.now() * 0.048));
    }
    if (Math.abs(forwardSpeed) < 0.35) {
      forwardSpeed = 0;
    } else {
      accel += -Math.sign(forwardSpeed) * brakeMag;
    }
  }

  if (input.handbrake) {
    if (Math.abs(forwardSpeed) > 0.4) {
      accel += -Math.sign(forwardSpeed) * 9.5;
    } else {
      forwardSpeed = 0;
    }
  }

  const aeroDrag = spec.dragCoeff * forwardSpeed * Math.abs(forwardSpeed) * 0.0082;
  const rollDrag = forwardSpeed * rollingResist;
  const engineBrake = effectiveThrottle < 0.05 && state.gear !== 0 ? forwardSpeed * 0.28 : 0;
  accel -= aeroDrag + rollDrag + engineBrake;

  const sampleAhead = sampleActiveGroundHeight(state.x + fwdX * 1.6, state.z + fwdZ * 1.6);
  const sampleBehind = sampleActiveGroundHeight(state.x - fwdX * 1.6, state.z - fwdZ * 1.6);
  const slopePitch = Math.atan2(sampleAhead - sampleBehind, 3.2);
  const sampleLeft = sampleActiveGroundHeight(state.x - rightX * 0.9, state.z - rightZ * 0.9);
  const sampleRight = sampleActiveGroundHeight(state.x + rightX * 0.9, state.z + rightZ * 0.9);
  const slopeRoll = Math.atan2(sampleRight - sampleLeft, 1.8);
  state.groundNormalPitch = slopePitch;
  state.groundNormalRoll = slopeRoll;

  accel -= Math.sin(slopePitch) * 9.81 * 0.85;

  const prevForwardSpeed = forwardSpeed;
  forwardSpeed += accel * dt;

  if (
    effectiveThrottle < 0.04 &&
    Math.abs(forwardSpeed) < 0.18 &&
    Math.abs(Math.sin(slopePitch)) < 0.04
  ) {
    forwardSpeed = 0;
  }

  const dirSign = forwardSpeed >= -0.05 ? 1 : -1;
  const turnSpeed = Math.min(1, Math.abs(forwardSpeed) / 3.4);
  const yawGripBoost = input.handbrake ? 1.48 : 1.0;
  const yawRate =
    -state.steerAngle *
    (1.72 / (1 + Math.abs(forwardSpeed) * 0.022)) *
    turnSpeed *
    dirSign *
    yawGripBoost;
  state.heading += yawRate * dt;

  const lateralGrip = input.handbrake ? 1.45 : grip * 6.8;
  lateralSpeed *= Math.exp(-lateralGrip * dt);

  const slipRatio = Math.min(1, Math.abs(lateralSpeed) / 6.5);
  state.driftIntensity = Math.max(
    state.absActive ? 0.55 : 0,
    input.handbrake && Math.abs(forwardSpeed) > 5 ? 0.85 : slipRatio
  );

  const newFwdX = -Math.sin(state.heading);
  const newFwdZ = -Math.cos(state.heading);
  const newRightX = Math.cos(state.heading);
  const newRightZ = -Math.sin(state.heading);
  state.vx = newFwdX * forwardSpeed + newRightX * lateralSpeed;
  state.vz = newFwdZ * forwardSpeed + newRightZ * lateralSpeed;

  // Sub-stepped integration + rigid multi-point collision solver (prevents wall tunneling at any speed!)
  const totalMove = Math.hypot(state.vx * dt, state.vz * dt);
  const substeps = Math.max(1, Math.min(6, Math.ceil(totalMove / 0.5)));
  const subDt = dt / substeps;
  for (let s = 0; s < substeps; s++) {
    state.x += state.vx * subDt;
    state.z += state.vz * subDt;
    resolveCarCollisions(state, spec, colliders);
  }

  // Re-sync signed forwardSpeed from post-collision velocity so impact stops momentum immediately
  forwardSpeed = state.vx * newFwdX + state.vz * newFwdZ;

  // Soft perimeter mountain clamp
  const bound = WORLD_HALF_SIZE - 45;
  if (Math.abs(state.x) > bound) {
    state.x = Math.sign(state.x) * bound;
    state.vx *= -0.35;
  }
  if (Math.abs(state.z) > bound) {
    state.z = Math.sign(state.z) * bound;
    state.vz *= -0.35;
  }

  const groundY = sampleActiveGroundHeight(state.x, state.z);
  state.y += (groundY - state.y) * Math.min(1, dt * 18);

  const longAccel = (forwardSpeed - prevForwardSpeed) / dt;
  const latAccel = forwardSpeed * yawRate;
  const roughBump =
    surface === 'piste'
      ? Math.sin(state.x * 2.4 + state.z * 2.1) *
        Math.min(1, Math.abs(forwardSpeed) / 14) *
        0.015
      : surface === 'sand' || surface === 'rock'
      ? Math.sin(state.x * 1.9 + state.z * 1.5) *
        Math.min(1, Math.abs(forwardSpeed) / 10) *
        0.028
      : 0;

  const targetPitch =
    Math.max(-0.085, Math.min(0.085, longAccel * 0.0042)) + slopePitch + roughBump;
  const targetRoll =
    Math.max(-0.095, Math.min(0.095, -latAccel * 0.0052)) + slopeRoll * 0.65;

  const k = spec.suspensionStiffness;
  const d = spec.suspensionDamping;
  state.pitchVel += ((targetPitch - state.pitch) * k - state.pitchVel * d) * dt;
  state.pitch += state.pitchVel * dt;
  state.rollVel += ((targetRoll - state.roll) * k - state.rollVel * d) * dt;
  state.roll += state.rollVel * dt;

  state.speedMs = forwardSpeed;
  state.speedKmh = forwardSpeed * 3.6;
  state.wheelSpin += (forwardSpeed / spec.wheelRadius) * dt;
  state.odometerKm += (Math.abs(forwardSpeed) * dt) / 1000;
  if (effectiveThrottle > 0.1) {
    state.fuel = Math.max(12, state.fuel - dt * 0.012 * (0.4 + effectiveThrottle));
  }
}
