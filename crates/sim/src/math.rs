//! Deterministic maths.
//!
//! The same seed must replay the same history on every machine, natively and in
//! WebAssembly. Basic IEEE operations and `sqrt` are exact everywhere, but the
//! platform's `sin`, `exp` and friends are not, so the simulation only ever uses
//! the approximations in this file.

pub const PI: f32 = core::f32::consts::PI;
pub const TAU: f32 = core::f32::consts::TAU;

#[inline]
pub fn clamp01(x: f32) -> f32 {
    x.clamp(0.0, 1.0)
}

#[inline]
pub fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

#[inline]
pub fn smoothstep(lo: f32, hi: f32, x: f32) -> f32 {
    let t = clamp01((x - lo) / (hi - lo));
    t * t * (3.0 - 2.0 * t)
}

/// Sine with an absolute error below 5e-6 for the angles the simulation uses.
#[inline]
pub fn sin(x: f32) -> f32 {
    // Wrap into [-PI, PI], then fold into [-PI/2, PI/2] where the series is tight.
    let mut x = x - TAU * (x * (1.0 / TAU) + 0.5).floor();
    if x > PI * 0.5 {
        x = PI - x;
    } else if x < -PI * 0.5 {
        x = -PI - x;
    }
    let s = x * x;
    x * (1.0 - s * (0.166_666_67 - s * (0.008_333_33 - s * (0.000_198_41 - s * 0.000_002_7))))
}

#[inline]
pub fn cos(x: f32) -> f32 {
    sin(x + PI * 0.5)
}

#[inline]
pub fn sin_cos(x: f32) -> (f32, f32) {
    (sin(x), cos(x))
}

/// Smooth, odd, saturates at +-1. Stands in for `tanh` and vectorises well.
#[inline]
pub fn squash(x: f32) -> f32 {
    let x = x.clamp(-3.0, 3.0);
    let s = x * x;
    x * (27.0 + s) / (27.0 + 9.0 * s)
}

/// `exp(-x)` for `x >= 0`, accurate to about 0.1 %.
#[inline]
pub fn decay(x: f32) -> f32 {
    // (1 + x/32 + x²/2048)^-32: five squarings of a second-order step.
    let mut y = 1.0 / (1.0 + x * (1.0 / 32.0) + x * x * (1.0 / 2048.0));
    y *= y;
    y *= y;
    y *= y;
    y *= y;
    y * y
}

/// Unit vector, or `fallback` when the input has no direction.
#[inline]
pub fn normalize_or(x: f32, y: f32, fallback: (f32, f32)) -> (f32, f32) {
    let l2 = x * x + y * y;
    if l2 > 1e-12 {
        let inv = 1.0 / l2.sqrt();
        (x * inv, y * inv)
    } else {
        fallback
    }
}

/// PCG32. Small, fast, and the whole state is two words that go in a save file.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rng {
    pub state: u64,
    pub stream: u64,
}

impl Rng {
    pub fn new(seed: u64) -> Self {
        let mut rng = Rng { state: 0, stream: (seed << 1) | 1 };
        rng.u32();
        rng.state = rng.state.wrapping_add(seed ^ 0x9E37_79B9_7F4A_7C15);
        rng.u32();
        rng
    }

    #[inline]
    pub fn u32(&mut self) -> u32 {
        let old = self.state;
        self.state = old.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(self.stream);
        let xorshifted = (((old >> 18) ^ old) >> 27) as u32;
        xorshifted.rotate_right((old >> 59) as u32)
    }

    /// Uniform in `[0, 1)`.
    #[inline]
    pub fn f32(&mut self) -> f32 {
        (self.u32() >> 8) as f32 * (1.0 / 16_777_216.0)
    }

    #[inline]
    pub fn range(&mut self, lo: f32, hi: f32) -> f32 {
        lo + (hi - lo) * self.f32()
    }

    /// Uniform in `[-1, 1)`.
    #[inline]
    pub fn signed(&mut self) -> f32 {
        self.f32() * 2.0 - 1.0
    }

    /// Approximately normal with unit variance; the tails stop at about 3.5.
    #[inline]
    pub fn normal(&mut self) -> f32 {
        (self.f32() + self.f32() + self.f32() + self.f32() - 2.0) * 1.732_050_8
    }

    #[inline]
    pub fn chance(&mut self, p: f32) -> bool {
        self.f32() < p
    }

    /// Uniform in `0..n`.
    #[inline]
    pub fn below(&mut self, n: usize) -> usize {
        ((self.u32() as u64 * n as u64) >> 32) as usize
    }

    /// Index drawn in proportion to `weights`, or `None` when they are all zero.
    pub fn weighted(&mut self, weights: &[f32]) -> Option<usize> {
        let total: f32 = weights.iter().sum();
        if total <= 0.0 {
            return None;
        }
        let mut roll = self.f32() * total;
        for (i, w) in weights.iter().enumerate() {
            roll -= w;
            if roll < 0.0 {
                return Some(i);
            }
        }
        weights.iter().rposition(|w| *w > 0.0)
    }

    /// Uniform direction.
    #[inline]
    pub fn unit(&mut self) -> (f32, f32) {
        let (s, c) = sin_cos(self.f32() * TAU);
        (c, s)
    }
}

/// Smooth value noise in `[-1, 1]`, periodic in nothing, seeded by `seed`.
pub fn noise2(x: f32, y: f32, seed: u32) -> f32 {
    let (fx, fy) = (x.floor(), y.floor());
    let (ix, iy) = (fx as i32, fy as i32);
    let (u, v) = (x - fx, y - fy);
    let (u, v) = (u * u * (3.0 - 2.0 * u), v * v * (3.0 - 2.0 * v));
    let h = |dx: i32, dy: i32| hash(ix + dx, iy + dy, seed);
    lerp(lerp(h(0, 0), h(1, 0), u), lerp(h(0, 1), h(1, 1), u), v)
}

#[inline]
fn hash(x: i32, y: i32, seed: u32) -> f32 {
    let mut h = (x as u32).wrapping_mul(0x9E37_79B1)
        ^ (y as u32).wrapping_mul(0x85EB_CA77)
        ^ seed.wrapping_mul(0xC2B2_AE3D);
    h ^= h >> 15;
    h = h.wrapping_mul(0x2C1B_3C6D);
    h ^= h >> 12;
    h = h.wrapping_mul(0x297A_2D39);
    h ^= h >> 15;
    (h >> 8) as f32 * (2.0 / 16_777_216.0) - 1.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trig_matches_the_standard_library() {
        for i in -4000..4000 {
            let x = i as f32 * 0.01;
            assert!((sin(x) - x.sin()).abs() < 2e-5, "sin({x})");
            assert!((cos(x) - x.cos()).abs() < 2e-5, "cos({x})");
        }
    }

    #[test]
    fn decay_matches_exp() {
        for i in 0..500 {
            let x = i as f32 * 0.02;
            assert!((decay(x) - (-x).exp()).abs() < 2e-3, "decay({x})");
        }
    }

    #[test]
    fn squash_is_bounded_and_odd() {
        for i in -100..100 {
            let x = i as f32 * 0.1;
            assert!(squash(x).abs() <= 1.0);
            assert_eq!(squash(x), -squash(-x));
        }
    }

    #[test]
    fn rng_is_uniform_enough_and_repeatable() {
        let mut a = Rng::new(7);
        let mut b = Rng::new(7);
        let mut buckets = [0u32; 10];
        for _ in 0..100_000 {
            let v = a.f32();
            assert_eq!(v, b.f32());
            buckets[(v * 10.0) as usize] += 1;
        }
        assert!(buckets.iter().all(|n| (9_500..10_500).contains(n)), "{buckets:?}");
    }

    #[test]
    fn weighted_ignores_zero_weights() {
        let mut rng = Rng::new(3);
        for _ in 0..1000 {
            assert_ne!(rng.weighted(&[1.0, 0.0, 2.0]), Some(1));
        }
        assert_eq!(rng.weighted(&[0.0, 0.0]), None);
    }
}
