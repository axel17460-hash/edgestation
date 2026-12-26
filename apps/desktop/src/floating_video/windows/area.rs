//! Boxes on the screen, and where the video goes in its card.

/// A box in pixels of the screen.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Area {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

/// The largest box with the shape of `shape` (width, height) in the middle of `cell`.
pub fn fit(cell: Area, shape: (i32, i32)) -> Area {
    let (w, h) = (f64::from(shape.0.max(1)), f64::from(shape.1.max(1)));
    let scale = (f64::from(cell.width) / w).min(f64::from(cell.height) / h);
    let (width, height) = ((w * scale).round() as i32, (h * scale).round() as i32);
    Area {
        x: cell.x + (cell.width - width) / 2,
        y: cell.y + (cell.height - height) / 2,
        width,
        height,
    }
}

/// True if the edges of both boxes are within a few pixels. A browser rounds the size of its
/// window to the shape of the video.
pub fn close(a: Area, b: Area) -> bool {
    let near = |a: i32, b: i32| (a - b).abs() <= 4;
    near(a.x, b.x)
        && near(a.y, b.y)
        && near(a.x + a.width, b.x + b.width)
        && near(a.y + a.height, b.y + b.height)
}

/// True if the middle of `inner` is in `outer`.
pub fn holds(outer: Area, inner: Area) -> bool {
    let (x, y) = (inner.x + inner.width / 2, inner.y + inner.height / 2);
    (outer.x..outer.x + outer.width).contains(&x) && (outer.y..outer.y + outer.height).contains(&y)
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn area(x: i32, y: i32, width: i32, height: i32) -> Area {
        Area { x, y, width, height }
    }

    #[test]
    fn a_video_fills_its_card_and_keeps_its_shape() {
        // Wide cells of the Edge leave room at the sides, high ones at the top and bottom.
        assert_eq!(fit(area(100, 1440, 1600, 720), (284, 160)), area(261, 1440, 1278, 720));
        assert_eq!(fit(area(0, 0, 320, 720), (320, 180)), area(0, 270, 320, 180));
    }

    #[test]
    fn a_video_dropped_off_the_edge_is_not_in_it() {
        let edge = area(0, 1440, 2560, 720);
        assert!(holds(edge, area(900, 1300, 640, 360)));
        assert!(!holds(edge, area(900, 1000, 640, 360)));
    }

    #[test]
    fn a_rounded_size_is_the_same_place() {
        assert!(close(area(0, 0, 1024, 576), area(0, 0, 1024, 578)));
        assert!(!close(area(0, 0, 1024, 576), area(0, 0, 819, 576)));
    }
}
