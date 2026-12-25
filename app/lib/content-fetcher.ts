import { reader } from './keystatic';
import { CURATED_CASE_STUDY_SLUGS } from '../data/content';
import { getBlogsTree, getArticlesTree } from '../services/content/ContentTreeSetup';
import {
  listWritingArticlesSafe,
  mergeBaselineWithDbArticles,
  toPublicArticleShape,
} from '@/lib/writing/repository';

const CURATED_ORDER = new Map<string, number>(
  CURATED_CASE_STUDY_SLUGS.map((slug, index) => [slug, index]),
);

async function readMdxBody(contentLoader: unknown): Promise<string> {
  if (typeof contentLoader !== 'function') {
    return '';
  }

  try {
    const raw = await (contentLoader as () => Promise<unknown>)();
    return typeof raw === 'string' ? raw : '';
  } catch {
    return '';
  }
}

export type FetchKeystaticOptions = {
  readonly includeBody?: boolean;
};

export async function fetchAllKeystaticData(
  options: FetchKeystaticOptions = {},
) {
  const includeBody = options.includeBody ?? true;
  const [blogsListRaw, articlesListRaw, projectsListRaw] = await Promise.all([
    reader.collections.blogs.all(),
    reader.collections.articles.all(),
    reader.collections.projects.all(),
  ]);

  const curatedProjects = await Promise.all(
    projectsListRaw
      .filter((p) => CURATED_ORDER.has(p.slug))
      .sort((a, b) => (CURATED_ORDER.get(a.slug) ?? 99) - (CURATED_ORDER.get(b.slug) ?? 99))
      .map(async (p) => ({
        id: p.slug,
        slug: p.slug,
        title: p.entry.title || '',
        description: p.entry.summary || '',
        content: includeBody ? await readMdxBody(p.entry.content) : '',
        date: p.entry.date || '',
        category: p.entry.category || 'AI & MCP',
        githubUrl: p.entry.githubUrl || undefined,
        repoUrl: p.entry.internalAppRoute || undefined,
        liveUrl: p.entry.liveUrl || undefined,
        featured: Boolean(p.entry.featured),
        techStack: p.entry.techStack ? [...p.entry.techStack] : [],
        thumbnail: p.entry.coverImage || '',
      })),
  );

  const blogsList = blogsListRaw.map((b) => ({
    id: b.slug,
    slug: b.slug,
    title: b.entry.title || '',
    summary: b.entry.summary || '',
    date: b.entry.date || '',
    category: (b.entry.category || 'DevLog') as 'Personal' | 'Lifestyle' | 'DevLog',
    coverImage: b.entry.coverImage || undefined,
  }));

  const baselineArticles = await Promise.all(
    articlesListRaw
      .sort((a, b) => (b.entry.publishedAt || '').localeCompare(a.entry.publishedAt || ''))
      .map(async (a) => ({
        id: a.slug,
        slug: a.slug,
        title: a.entry.title || '',
        excerpt: a.entry.excerpt || '',
        publishedAt: a.entry.publishedAt || '',
        tags: a.entry.tags ? [...a.entry.tags] : [],
        readTime: a.entry.readTime || '',
        content: includeBody ? await readMdxBody(a.entry.content) : '',
        author: {
          name: a.entry.authorName || 'Anothai Vichapaiboon',
          avatar: a.entry.authorAvatar || '',
        },
      })),
  );

  const baselineAuthorMap = new Map(
    baselineArticles.map((article) => [article.slug, article.author]),
  );
  const dbWritingRows = await listWritingArticlesSafe();
  const mergedArticles = mergeBaselineWithDbArticles(baselineArticles, dbWritingRows, {
    includeNonPublic: false,
  });
  const articlesList = mergedArticles.map((article) => {
    const publicArticle = toPublicArticleShape(article, baselineAuthorMap);
    return includeBody ? publicArticle : { ...publicArticle, content: '' };
  });

  const [blogsTree, articlesTree] = await Promise.all([
    getBlogsTree(articlesList, blogsList),
    getArticlesTree(articlesList, blogsList),
  ]);

  return { projectsList: curatedProjects, blogsTree, articlesTree, blogsList, articlesList };
}
