import { describe, expect, it } from 'vite-plus/test';
import { downscale } from './downscale.ts';

const MiB = 1024 * 1024;

/** A photo-like 6000×4000 PNG: gradients, shapes and fine detail, so the JPEG is not trivial. */
async function photoLikePng(width: number, height: number): Promise<File> {
	const canvas = new OffscreenCanvas(width, height);
	const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
	const sky = ctx.createLinearGradient(0, 0, width, height);
	sky.addColorStop(0, '#1e3a8a');
	sky.addColorStop(0.5, '#f59e0b');
	sky.addColorStop(1, '#065f46');
	ctx.fillStyle = sky;
	ctx.fillRect(0, 0, width, height);
	for (let i = 0; i < 400; i++) {
		ctx.fillStyle = `hsl(${(i * 37) % 360} 70% ${30 + (i % 40)}% / 0.6)`;
		ctx.beginPath();
		ctx.arc((i * 997) % width, (i * 613) % height, 40 + (i % 9) * 30, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.strokeStyle = 'rgb(255 255 255 / 0.25)';
	for (let x = 0; x < width; x += 24) {
		ctx.beginPath();
		ctx.moveTo(x, 0);
		ctx.lineTo(x + height / 3, height);
		ctx.stroke();
	}
	const png = await canvas.convertToBlob({ type: 'image/png' });
	return new File([png], 'big.png', { type: 'image/png' });
}

describe('downscale', () => {
	it(
		'turns a 6000×4000 PNG into a JPEG ≤ 4 MiB with long edge ≤ 2560',
		{ timeout: 60_000 },
		async () => {
			const file = await photoLikePng(6000, 4000);

			const out = await downscale(file);

			expect(out.type).toBe('image/jpeg');
			expect(out.size).toBeLessThanOrEqual(4 * MiB);
			const bitmap = await createImageBitmap(out);
			expect(Math.max(bitmap.width, bitmap.height)).toBeLessThanOrEqual(2560);
			expect(bitmap.width / bitmap.height).toBeCloseTo(1.5, 2);
			bitmap.close();
		}
	);

	it('keeps a 1 px side when scaling a very narrow image', async () => {
		const canvas = new OffscreenCanvas(10_000, 1);
		const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
		ctx.fillStyle = '#65a30d';
		ctx.fillRect(0, 0, 10_000, 1);
		const png = await canvas.convertToBlob({ type: 'image/png' });

		const out = await downscale(new File([png], 'line.png', { type: 'image/png' }));

		const bitmap = await createImageBitmap(out);
		expect([bitmap.width, bitmap.height]).toEqual([2560, 1]);
		bitmap.close();
	});

	it('keeps the transparency of a PNG it has to shrink', async () => {
		const canvas = new OffscreenCanvas(3000, 2000);
		const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
		ctx.fillStyle = '#2563eb';
		ctx.fillRect(0, 0, 1500, 2000); // the right half stays fully transparent
		const png = await canvas.convertToBlob({ type: 'image/png' });

		const out = await downscale(new File([png], 'logo.png', { type: 'image/png' }));

		expect(['image/webp', 'image/png']).toContain(out.type);
		const bitmap = await createImageBitmap(out);
		const check = new OffscreenCanvas(bitmap.width, bitmap.height);
		const checkCtx = check.getContext('2d') as OffscreenCanvasRenderingContext2D;
		checkCtx.drawImage(bitmap, 0, 0);
		expect(checkCtx.getImageData(bitmap.width - 10, 10, 1, 1).data[3]).toBe(0);
		expect(checkCtx.getImageData(10, 10, 1, 1).data[3]).toBe(255);
		bitmap.close();
	});
});
