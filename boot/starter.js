import LibraryClientConstants from '@thzero/library_client/constants';

import LibraryClientUtility from '@thzero/library_client/utility/index';
import LibraryCommonUtility from '@thzero/library_common/utility';

import starter from '@thzero/library_client_firebase/boot/starter';

// export default async ({
export default async ({router}) => {
	const serviceLogger = LibraryClientUtility.$injector.getService(LibraryClientConstants.InjectorKeys.SERVICE_LOGGER);

    router.beforeResolve(async (to, from) => {
        const correlationId = LibraryCommonUtility.correlationId();
        serviceLogger.debug('middleware', 'router.beforeResolve', null, to, correlationId);
		const records = to.matched.filter(record => record.meta && record.meta.requiresAuth);
		if (records.length === 0)
			return;

		// Every record in the chain is checked on its own terms, so a child's roles
		// cannot be skipped because its parent also requires auth.
		const checks = records
			.map(record => {
				const roles = Array.isArray(record.meta.requiresAuthRoles) ? record.meta.requiresAuthRoles : [];
				const logical = ((roles.length > 0) && !String.isNullOrEmpty(record.meta.requiresAuthLogical)) ? record.meta.requiresAuthLogical : null;
				return { roles, logical };
			})
			.filter(check => check.roles.length > 0);
		if (checks.length === 0)
			checks.push({ roles: [], logical: null });

		const serviceAuth = LibraryClientUtility.$injector.getService(LibraryClientConstants.InjectorKeys.SERVICE_AUTH);
		for (const check of checks) {
			serviceLogger.debug('starter', 'beforeResolve', 'authorization.check', check, correlationId);
			const result = await serviceAuth.resolveAuthorization(correlationId, check.roles, check.logical);
			serviceLogger.debug('starter', 'beforeResolve', 'authorization.result', result, correlationId);
			if (!result)
				return '/';
		}

        serviceLogger.info2('authorization - success');
        // console.log('authorization - success');
    });

	return await starter({ router });
}
