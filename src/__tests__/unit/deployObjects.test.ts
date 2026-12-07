import { describe, it, expect } from 'bun:test';
import { deployObjects, deploySavedObjects, resolveObjectIds, DeployLockedError, DEPLOY_LOCKED } from '../../index';
import type { DatasphereRequestor, DatasphereRequestOptions } from '../../index';
import { ok } from '../../types/result';

// The designObjects listing (shortened) and the lock text of a tenant notification (MadibaDemo, 2026-12-04)
const SPACE = 'ARTISANHANA';
const SPACE_ID = '5f1d2c3b-0000-4000-8000-000000000001';
const DESIGN_OBJECTS = { results: [
    { space_id: SPACE_ID, id: 'guid-q01', name: 'PAR_ART_ZSNAP_F70S_Q01' },
    { space_id: SPACE_ID, id: 'guid-q02', name: 'PAR_ART_ZSNAP_F70S_Q02' },
] };
const LOCKED = 'Deployment cannot be started as another "Deployment" initiated by "EBOSCH" is using the required artifact "PAR_ART_ZSNAP_F70G_GLACCOUNTHIERARCHYLEVEL". Re-try after some time.';

// Answers designObjects with the listing and the deploy with `deploy`; records every request
function fakeRequestor(deploy: { status: number; body: string }): { requestor: DatasphereRequestor; sent: DatasphereRequestOptions[] } {
    const sent: DatasphereRequestOptions[] = [];
    const requestor: DatasphereRequestor = {
        request: async options => {
            sent.push(options);
            if (options.path.endsWith('/designObjects')) return ok(new Response(JSON.stringify(DESIGN_OBJECTS), { status: 200 }));
            return ok(new Response(deploy.body, { status: deploy.status }));
        },
    };
    return { requestor, sent };
}

describe('deploy saved objects', () => {
    it('resolves the names to object IDs, then posts the deploy importCsn sends, and saves nothing', async () => {
        const { requestor, sent } = fakeRequestor({ status: 200, body: '{}' });
        const [result, error] = await deploySavedObjects(requestor, SPACE, SPACE_ID, ['PAR_ART_ZSNAP_F70S_Q02', 'PAR_ART_ZSNAP_F70S_Q02']);
        expect(error).toBeNull();
        expect(result).toEqual({ names: ['PAR_ART_ZSNAP_F70S_Q02'], objectIds: ['guid-q02'] });
        expect(sent.map(options => [options.method, options.path])).toEqual([['GET', `/deepsea/repository/${SPACE}/designObjects`], ['POST', `/dwaas-core/deploy/${SPACE}/objects`]]);
        expect(JSON.parse(sent[1]?.body ?? '{}')).toEqual({ folderGuid: SPACE_ID, objectIds: ['guid-q02'], spaceName: SPACE });
    });

    it('a name not in the space deploys nothing', async () => {
        const { requestor, sent } = fakeRequestor({ status: 200, body: '{}' });
        const [, error] = await deploySavedObjects(requestor, SPACE, SPACE_ID, ['PAR_ART_ZSNAP_F70S_Q02', 'MISSING']);
        expect(error?.message).toContain('not in space ARTISANHANA: MISSING (nothing was deployed)');
        expect(sent.some(options => options.method === 'POST')).toBe(false);
        const [, empty] = await deploySavedObjects(requestor, SPACE, SPACE_ID, []);
        expect(empty?.message).toContain('no object names given');
    });

    it('a deploy refused because another deployment holds an object is a DeployLockedError (code DEPLOY_LOCKED); other refusals are plain errors', async () => {
        const locked = fakeRequestor({ status: 409, body: JSON.stringify({ message: LOCKED }) });
        const [, lockError] = await deploySavedObjects(locked.requestor, SPACE, SPACE_ID, ['PAR_ART_ZSNAP_F70S_Q02']);
        expect(lockError).toBeInstanceOf(DeployLockedError);
        expect((lockError as DeployLockedError).code).toBe(DEPLOY_LOCKED);
        expect(lockError?.message).toContain('HTTP 409');

        const refused = fakeRequestor({ status: 500, body: 'boom' });
        const [, otherError] = await deployObjects(refused.requestor, SPACE, SPACE_ID, ['guid-q02']);
        expect(otherError).not.toBeInstanceOf(DeployLockedError);
        expect(otherError?.message).toBe('Deploy objects (1): HTTP 500 — boom');
    });

    it('resolveObjectIds maps only the names asked for', async () => {
        const [found, error] = await resolveObjectIds(fakeRequestor({ status: 200, body: '' }).requestor, SPACE, ['PAR_ART_ZSNAP_F70S_Q01', 'OTHER']);
        expect(error).toBeNull();
        expect([...(found ?? new Map()).entries()]).toEqual([['PAR_ART_ZSNAP_F70S_Q01', 'guid-q01']]);
    });
});
