/**
 * The site blob cursor's head, in viewport px, written by `BlobCursor` on every frame it renders:
 * its centre (`x`, `y`; with a top-left hotspot it rests `r × HOTSPOT_LEAD` right of and below the
 * pointer) and radius `r`, 0 while no head shows. `color` is the head's on-screen CSS colour (after
 * tone mapping), empty until the first one.
 */
export const cursorHead = { x: 0, y: 0, r: 0, color: '' };
