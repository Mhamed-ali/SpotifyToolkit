import { findWorkflow } from './workflows.js';

/**
 * The address of a tool and of the playlists chosen in it, such as '#duplicates' or '#songs/37i9dQZF1DX'. Home
 * has none. A browser does not send this part of an address to a server.
 */
export const writeAddress = (workflow, scopeIds) => {
    if (workflow === 'home') return '';
    const hasChoice = findWorkflow(workflow).usesScope && !scopeIds.has('ALL');
    return `#${workflow}${hasChoice ? `/${[...scopeIds].join()}` : ''}`;
};

/**
 * What writeAddress made an address of, or null when it is not the address of a tool. `scopeIds` is null for a
 * tool that does not look at chosen playlists.
 */
export const readAddress = (hash) => {
    const [id, playlists = ''] = hash.slice(1).split('/');
    const workflow = findWorkflow(id || 'home');
    if (!workflow) return null;
    const ids = playlists.split(',').filter(Boolean);
    return { workflow: workflow.id, scopeIds: workflow.usesScope ? new Set(ids.length > 0 ? ids : ['ALL']) : null };
};
