import { beforeEach, describe, expect, it, vi } from 'vitest';

import LibraryClientConstants from '@thzero/library_client/constants';
import LibraryClientUtility from '@thzero/library_client/utility/index';

import starter from '../boot/starter';

describe('starter', () => {
	let auth;
	let guard;
	let router;

	beforeEach(async () => {
		auth = {
			initialize: vi.fn(async () => true),
			resolveAuthorization: vi.fn(async () => true)
		};
		const services = {
			[LibraryClientConstants.InjectorKeys.SERVICE_AUTH]: auth,
			[LibraryClientConstants.InjectorKeys.SERVICE_LOGGER]: { debug() {}, info2() {} }
		};
		LibraryClientUtility.$injector = { getService: (key) => services[key] };
		LibraryClientUtility.$navRouter = { push: vi.fn() };

		guard = null;
		router = { beforeResolve: (fn) => { guard = fn; } };

		await starter({ router });
	});

	it('initializes the auth service with the router', () => {
		// it called the base starter with the router itself, where { router } is expected
		expect(auth.initialize).toHaveBeenCalledWith(expect.any(String), router);
	});

	it('installs a route guard', () => {
		expect(guard).toBeTypeOf('function');
	});

	it('lets an authorized navigation through', async () => {
		expect(await guard({ matched: [ { meta: { requiresAuth: true } } ] }, {})).toBeUndefined();
	});

	it('passes the required roles and the logical to the auth service', async () => {
		await guard({ matched: [ { meta: { requiresAuth: true, requiresAuthRoles: [ 'admin' ], requiresAuthLogical: 'and' } } ] }, {});

		// the logical is a string; testing it with Array.isArray turned every 'and' into null
		expect(auth.resolveAuthorization).toHaveBeenCalledWith(expect.any(String), [ 'admin' ], 'and');
	});

	it('passes no logical when the route declares none', async () => {
		await guard({ matched: [ { meta: { requiresAuth: true, requiresAuthRoles: [ 'admin' ] } } ] }, {});

		expect(auth.resolveAuthorization).toHaveBeenCalledWith(expect.any(String), [ 'admin' ], null);
	});

	it('skips routes that do not require auth', async () => {
		expect(await guard({ matched: [ { meta: { requiresAuth: false } } ] }, {})).toBeUndefined();

		expect(auth.resolveAuthorization).not.toHaveBeenCalled();
	});

	it('sends a refused navigation home', async () => {
		auth.resolveAuthorization.mockResolvedValue(false);

		expect(await guard({ matched: [ { meta: { requiresAuth: true } } ] }, {})).toBe('/');
		expect(LibraryClientUtility.$navRouter.push).not.toHaveBeenCalled();
	});

	// the guard read the first record requiring auth, usually the parent layout,
	// and let any signed-in user through to a child that requires a role
	it('checks the roles of a child route when its parent also requires auth', async () => {
		await guard({ matched: [ { meta: { requiresAuth: true } }, { meta: { requiresAuth: true, requiresAuthRoles: [ 'admin' ] } } ] }, {});

		expect(auth.resolveAuthorization).toHaveBeenCalledTimes(1);
		expect(auth.resolveAuthorization).toHaveBeenCalledWith(expect.any(String), [ 'admin' ], null);
	});

	it('checks the roles of every record, each with its own logical', async () => {
		await guard({ matched: [
			{ meta: { requiresAuth: true, requiresAuthRoles: [ 'user', 'member' ], requiresAuthLogical: 'or' } },
			{ meta: { requiresAuth: true, requiresAuthRoles: [ 'admin' ], requiresAuthLogical: 'and' } }
		] }, {});

		expect(auth.resolveAuthorization.mock.calls.map(c => c.slice(1))).toEqual([
			[ [ 'user', 'member' ], 'or' ],
			[ [ 'admin' ], 'and' ]
		]);
	});

	it('refuses when the roles of any record are refused', async () => {
		auth.resolveAuthorization.mockImplementation(async (id, roles) => !roles.includes('admin'));

		expect(await guard({ matched: [
			{ meta: { requiresAuth: true, requiresAuthRoles: [ 'user' ] } },
			{ meta: { requiresAuth: true, requiresAuthRoles: [ 'admin' ] } }
		] }, {})).toBe('/');
	});

	it('checks sign-in once when no record names roles', async () => {
		await guard({ matched: [ { meta: { requiresAuth: true } }, { meta: { requiresAuth: true } } ] }, {});

		expect(auth.resolveAuthorization).toHaveBeenCalledTimes(1);
		expect(auth.resolveAuthorization).toHaveBeenCalledWith(expect.any(String), [], null);
	});
});
