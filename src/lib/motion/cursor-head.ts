/**
 * The site blob cursor's head, in viewport px, written by `BlobCursor` on every frame it renders
 * and read by the living blob portrait to grow a goo neck toward it. `r` is 0 while no head shows;
 * `color` is the head's on-screen CSS colour (after tone mapping), empty until the first one.
 */
export const cursorHead = { x: 0, y: 0, r: 0, color: '' };
