import Fuse from "fuse.js";

export type SearchablePost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string[];
  tags: string[];
  category: string;
  author: string;
};

export function fuzzySearchPosts<T extends SearchablePost>(items: T[], query: string, limit = 20): T[] {
  const q = query.trim();
  if (!q) return items.slice(0, limit);

  const fuse = new Fuse(items, {
    includeScore: true,
    shouldSort: true,
    ignoreLocation: true,
    threshold: 0.38, // typo-tolerant but not too loose
    minMatchCharLength: 2,
    keys: [
      { name: "title", weight: 0.45 },
      { name: "excerpt", weight: 0.2 },
      { name: "tags", weight: 0.15 },
      { name: "category", weight: 0.1 },
      { name: "author", weight: 0.05 },
      { name: "body", weight: 0.05 },
    ],
  });

  return fuse.search(q).slice(0, limit).map((r) => r.item);
}
