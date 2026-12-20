import Fuse from "fuse.js";
function normalize(value) {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}
function alpha(value) {
    return value
        .toLowerCase()
        .replace(/[^a-z\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}
function tokens(value) {
    return normalize(value).split(" ").filter(Boolean);
}
function alphaTokens(value) {
    return alpha(value).split(" ").filter(Boolean);
}
function levenshtein(a, b) {
    if (a === b)
        return 0;
    if (!a.length)
        return b.length;
    if (!b.length)
        return a.length;
    const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    const curr = new Array(b.length + 1);
    for (let i = 1; i <= a.length; i++) {
        curr[0] = i;
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        }
        for (let j = 0; j <= b.length; j++)
            prev[j] = curr[j];
    }
    return prev[b.length];
}
function similarity(a, b) {
    const max = Math.max(a.length, b.length);
    if (!max)
        return 1;
    return 1 - levenshtein(a, b) / max;
}
function scorePost(post, query) {
    const q = normalize(query);
    const qAlpha = alpha(query);
    const qTokens = [...new Set([...tokens(query), ...alphaTokens(query)])];
    if (!q && !qAlpha)
        return 0;
    const title = normalize(post.title);
    const slug = normalize(post.slug.replace(/-/g, " "));
    const excerpt = normalize(post.excerpt);
    const body = normalize(post.body.join(" "));
    const tags = normalize(post.tags.join(" "));
    const category = normalize(post.category.replace(/-/g, " "));
    const author = normalize(post.author);
    const haystack = [title, slug, excerpt, body, tags, category, author].join(" ");
    const hayAlpha = alpha(haystack);
    let score = 0;
    if (title === q || slug === q)
        score += 120;
    if (q && title.includes(q))
        score += 80;
    if (q && slug.includes(q))
        score += 70;
    if (q && excerpt.includes(q))
        score += 45;
    if (q && tags.includes(q))
        score += 40;
    if (q && category.includes(q))
        score += 30;
    if (q && body.includes(q))
        score += 25;
    if (qAlpha && title.includes(qAlpha))
        score += 75;
    if (qAlpha && slug.includes(qAlpha))
        score += 65;
    if (qAlpha && excerpt.includes(qAlpha))
        score += 40;
    for (const token of qTokens) {
        if (token.length < 2)
            continue;
        if (title.includes(token))
            score += 18;
        if (slug.includes(token))
            score += 16;
        if (excerpt.includes(token))
            score += 10;
        if (tags.includes(token))
            score += 10;
        if (body.includes(token))
            score += 6;
        if (category.includes(token))
            score += 6;
        const candidates = [
            ...tokens(title),
            ...tokens(slug),
            ...tokens(tags),
            ...tokens(category),
            ...alphaTokens(title),
            ...alphaTokens(slug),
        ];
        let best = 0;
        for (const candidate of candidates) {
            if (!candidate)
                continue;
            if (candidate.startsWith(token) || token.startsWith(candidate)) {
                best = Math.max(best, 0.94);
            }
            // Partial containment helps mangled queries like "eduation" / "teting".
            if (candidate.length >= 4 && token.length >= 4) {
                const shorter = candidate.length < token.length ? candidate : token;
                const longer = candidate.length < token.length ? token : candidate;
                if (longer.includes(shorter.slice(0, Math.max(3, Math.floor(shorter.length * 0.7))))) {
                    best = Math.max(best, 0.72);
                }
            }
            best = Math.max(best, similarity(token, candidate));
        }
        if (best >= 0.8)
            score += Math.round(best * 22);
        else if (best >= 0.62)
            score += Math.round(best * 12);
    }
    // Helps mangled queries like "eduation teting" / "eduabh1hs1he".
    const compactHay = haystack.replace(/\s+/g, "");
    const compactQ = q.replace(/\s+/g, "");
    const compactHayAlpha = hayAlpha.replace(/\s+/g, "");
    const compactQAlpha = qAlpha.replace(/\s+/g, "");
    if (compactQ.length >= 4 && compactHay.includes(compactQ))
        score += 35;
    if (compactQAlpha.length >= 4 && compactHayAlpha.includes(compactQAlpha))
        score += 35;
    if (compactQAlpha.length >= 4) {
        for (const candidate of [title, slug, excerpt, tags].map((v) => v.replace(/\s+/g, ""))) {
            const sim = similarity(compactQAlpha, candidate.slice(0, Math.max(compactQAlpha.length, candidate.length)));
            if (sim >= 0.55)
                score += Math.round(sim * 25);
        }
    }
    return score;
}
export function fuzzySearchPosts(items, query, limit = 20) {
    const q = query.trim();
    if (!q)
        return items.slice(0, limit);
    const fuse = new Fuse(items, {
        includeScore: true,
        shouldSort: true,
        ignoreLocation: true,
        threshold: 0.55,
        minMatchCharLength: 2,
        keys: [
            { name: "title", weight: 0.45 },
            { name: "slug", weight: 0.15 },
            { name: "excerpt", weight: 0.15 },
            { name: "tags", weight: 0.1 },
            { name: "category", weight: 0.07 },
            { name: "author", weight: 0.03 },
            { name: "body", weight: 0.05 },
        ],
    });
    const fuseResults = fuse.search(q, { limit: Math.max(limit * 3, 30) }).map((r) => r.item);
    const ranked = items
        .map((item) => ({ item, score: scorePost(item, q) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((entry) => entry.item);
    const seen = new Set();
    const merged = [];
    for (const item of [...fuseResults, ...ranked]) {
        if (seen.has(item.id))
            continue;
        seen.add(item.id);
        merged.push(item);
        if (merged.length >= limit)
            break;
    }
    // Last resort: keep a very loose fuzzy pass so badly misspelled queries still return something relevant.
    if (!merged.length) {
        const loose = new Fuse(items, {
            includeScore: true,
            ignoreLocation: true,
            threshold: 0.72,
            minMatchCharLength: 2,
            keys: ["title", "slug", "excerpt", "tags", "category", "body"],
        });
        return loose.search(q, { limit }).map((r) => r.item);
    }
    return merged;
}
//# sourceMappingURL=search.service.js.map