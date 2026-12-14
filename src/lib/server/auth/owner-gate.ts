import type { ValidateUserInfoResult, ValidateUserInfoSource } from 'better-auth';

/**
 * Owner-only gate for `user.validateUserInfo`: only the configured GitHub account may be
 * provisioned. The GitHub id is read from the raw provider profile, where it is a number at
 * runtime, so it is compared as a string.
 */
export function ownerGate(
	source: Pick<ValidateUserInfoSource, 'method' | 'oauth'>,
	ownerId: string
): ValidateUserInfoResult | undefined {
	if (
		source.method !== 'oauth' ||
		source.oauth?.providerId !== 'github' ||
		String(source.oauth.profile?.id) !== ownerId
	) {
		return { error: 'not_allowed' };
	}
	return undefined;
}
