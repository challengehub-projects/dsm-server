import NodeCache from "node-cache";
/**
 * Single-instance in-memory cache.
 * The database stays the source of truth — every mutating admin action
 * invalidates the keys that depend on it.
 */
const store = new NodeCache({
    stdTTL: 60,
    checkperiod: 120,
    useClones: false,
    deleteOnExpire: true,
});
export const cacheTtl = {
    list: 30,
    post: 60,
    fullPost: 30,
    trending: 60,
    search: 30,
    corpus: 120,
};
// Single-flight: concurrent requests for the same cold key share one DB load.
const inflight = new Map();
export async function cached(key, ttl, loader) {
    const hit = store.get(key);
    if (hit !== undefined)
        return hit;
    const running = inflight.get(key);
    if (running)
        return running;
    const promise = Promise.resolve()
        .then(loader)
        .then((value) => {
        store.set(key, value, ttl);
        return value;
    })
        .finally(() => {
        inflight.delete(key);
    });
    inflight.set(key, promise);
    return promise;
}
function deleteWithPrefix(prefix) {
    for (const key of store.keys()) {
        if (key.startsWith(prefix))
            store.del(key);
    }
}
export function invalidatePosts() {
    deleteWithPrefix("posts:");
    deleteWithPrefix("post:");
    deleteWithPrefix("search:");
}
export function invalidateComments(postSlug) {
    deleteWithPrefix("comments:");
    // List/trending/search cards carry commentCount, so they must refresh too.
    deleteWithPrefix("posts:");
    deleteWithPrefix("search:");
    if (postSlug) {
        store.del(`post:full:${postSlug}`);
        store.del(`post:raw:${postSlug}`);
    }
    else {
        deleteWithPrefix("post:");
    }
}
export function invalidateCategories() {
    deleteWithPrefix("categories:");
}
export function clearCache() {
    store.flushAll();
}
export function cacheStats() {
    return store.getStats();
}
//# sourceMappingURL=cache.js.map