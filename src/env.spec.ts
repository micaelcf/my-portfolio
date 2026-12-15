import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vite-plus/test';
import { parseEncryptionKey, parseGithubId, parseLongSecret, variables } from './env.ts';

describe('env schemas', () => {
	it('declares every variable the contract requires', () => {
		expect(Object.keys(variables).sort()).toEqual(
			[
				'BETTER_AUTH_SECRET',
				'BYPASS_TOKEN',
				'DATABASE_URL',
				'DIRECT_DATABASE_URL',
				'GITHUB_CLIENT_ID',
				'GITHUB_CLIENT_SECRET',
				'GITHUB_TOKEN',
				'INTEGRATIONS_ENCRYPTION_KEY',
				'ORIGIN',
				'OWNER_GITHUB_ID'
			].sort()
		);
	});

	it('accepts a 32-byte key and rejects a 31-byte one', () => {
		const good = randomBytes(32).toString('base64');
		expect(parseEncryptionKey(good)).toBe(good);
		expect(() => parseEncryptionKey(randomBytes(31).toString('base64'))).toThrow(
			'exactly 32 bytes'
		);
		expect(() => parseEncryptionKey(undefined)).toThrow('exactly 32 bytes');
	});

	it('accepts a positive numeric GitHub id and rejects anything else', () => {
		expect(parseGithubId('4242')).toBe('4242');
		expect(() => parseGithubId('abc')).toThrow('numeric GitHub user id');
		expect(() => parseGithubId('')).toThrow('numeric GitHub user id');
		expect(() => parseGithubId('0')).toThrow('positive');
		expect(() => parseGithubId('0042')).toThrow('positive');
		expect(() => parseGithubId('-5')).toThrow('positive');
	});

	it('requires long secrets of at least 32 characters', () => {
		expect(() => parseLongSecret('x'.repeat(31))).toThrow('at least 32 characters');
		expect(parseLongSecret('x'.repeat(32))).toHaveLength(32);
	});
});
