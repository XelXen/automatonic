//! A uniform grid for neighbour queries, rebuilt from scratch with a counting sort.

#[derive(Default)]
pub struct Grid {
    cell: f32,
    inv: f32,
    n: usize,
    origin: f32,
    /// `items[start[k]..start[k + 1]]` are the things in grid cell `k`.
    start: Vec<u32>,
    items: Vec<u32>,
    keys: Vec<u32>,
}

impl Grid {
    pub fn new(cell: f32) -> Grid {
        Grid {
            cell,
            inv: 1.0 / cell,
            n: 0,
            origin: 0.0,
            start: Vec::new(),
            items: Vec::new(),
            keys: Vec::new(),
        }
    }

    /// Index everything `points` yields as `(id, x, y)`. Points outside
    /// `[-extent, extent]` are filed in the nearest edge cell.
    pub fn rebuild(&mut self, extent: f32, points: impl Iterator<Item = (u32, f32, f32)> + Clone) {
        self.n = ((2.0 * extent * self.inv).ceil() as usize).max(1);
        self.origin = -extent;
        self.start.clear();
        self.start.resize(self.n * self.n + 1, 0);
        self.keys.clear();
        for (_, x, y) in points.clone() {
            let k = self.column(x) + self.column(y) * self.n;
            self.keys.push(k as u32);
            self.start[k + 1] += 1;
        }
        for k in 1..self.start.len() {
            self.start[k] += self.start[k - 1];
        }
        self.items.clear();
        self.items.resize(self.keys.len(), 0);
        // Fill each bucket from its end so that no second array of cursors is needed.
        let mut cursor = std::mem::take(&mut self.start);
        for (key, (id, _, _)) in self.keys.iter().zip(points) {
            let slot = &mut cursor[*key as usize];
            self.items[*slot as usize] = id;
            *slot += 1;
        }
        cursor.rotate_right(1);
        cursor[0] = 0;
        self.start = cursor;
    }

    #[inline]
    pub fn size(&self) -> usize {
        self.n
    }

    /// The raw index: where each grid cell starts, and the items in grid order.
    #[inline]
    pub fn order(&self) -> (&[u32], &[u32]) {
        (&self.start, &self.items)
    }

    #[inline]
    pub fn cell_size(&self) -> f32 {
        self.cell
    }

    #[inline]
    pub fn column(&self, v: f32) -> usize {
        // Casting a negative or NaN float to `usize` gives 0, which is what we want.
        (((v - self.origin) * self.inv) as usize).min(self.n.max(1) - 1)
    }

    #[inline]
    pub fn at(&self, cx: usize, cy: usize) -> &[u32] {
        let k = cx + cy * self.n;
        &self.items[self.start[k] as usize..self.start[k + 1] as usize]
    }

    /// Call `f` with every item whose grid cell touches the square around a point.
    #[inline]
    pub fn around(&self, x: f32, y: f32, radius: f32, mut f: impl FnMut(u32)) {
        if self.n == 0 {
            return;
        }
        let (x0, x1) = (self.column(x - radius), self.column(x + radius));
        let (y0, y1) = (self.column(y - radius), self.column(y + radius));
        for cy in y0..=y1 {
            let row = cy * self.n;
            let (from, to) = (self.start[row + x0] as usize, self.start[row + x1 + 1] as usize);
            for &item in &self.items[from..to] {
                f(item);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::math::Rng;

    #[test]
    fn finds_exactly_what_brute_force_finds() {
        let mut rng = Rng::new(1);
        let points: Vec<(u32, f32, f32)> =
            (0..800).map(|i| (i, rng.signed() * 50.0, rng.signed() * 50.0)).collect();
        let mut grid = Grid::new(3.2);
        grid.rebuild(50.0, points.iter().copied());
        for _ in 0..200 {
            let (x, y, r) = (rng.signed() * 55.0, rng.signed() * 55.0, rng.range(0.5, 12.0));
            let near = |p: &(u32, f32, f32)| (p.1 - x).powi(2) + (p.2 - y).powi(2) < r * r;
            let mut found: Vec<u32> = Vec::new();
            grid.around(x, y, r, |i| {
                if near(&points[i as usize]) {
                    found.push(i);
                }
            });
            found.sort();
            let expected: Vec<u32> = points.iter().filter(|p| near(p)).map(|p| p.0).collect();
            assert_eq!(found, expected);
        }
    }

    #[test]
    fn an_empty_grid_is_harmless() {
        let mut grid = Grid::new(2.0);
        grid.around(0.0, 0.0, 5.0, |_| panic!("nothing here"));
        grid.rebuild(10.0, std::iter::empty());
        grid.around(0.0, 0.0, 50.0, |_| panic!("nothing here"));
    }
}
