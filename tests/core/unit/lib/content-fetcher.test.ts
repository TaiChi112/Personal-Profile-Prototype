import { expect, test, describe, mock, beforeEach } from 'bun:test';
import { fetchAllKeystaticData } from '../../../../app/lib/content-fetcher';

// 1. Mock Keystatic Reader
const mockBlogsAll = mock(() => Promise.resolve([]));
const mockArticlesAll = mock(() => Promise.resolve([]));
const mockProjectsAll = mock(() => Promise.resolve([]));

mock.module('../../../../app/lib/keystatic', () => ({
  reader: {
    collections: {
      blogs: { all: mockBlogsAll },
      articles: { all: mockArticlesAll },
      projects: { all: mockProjectsAll },
    }
  }
}));

// Removed mock.module for ContentTreeSetup to prevent bleeding into ContentTreeSetup.test.ts

describe('content-fetcher', () => {
  beforeEach(() => {
    mockBlogsAll.mockReset();
    mockArticlesAll.mockReset();
    mockProjectsAll.mockReset();
    
    // Setup default happy path
    mockBlogsAll.mockResolvedValue([]);
    mockArticlesAll.mockResolvedValue([]);
    mockProjectsAll.mockResolvedValue([]);
  });

  test('should fetch and map empty collections correctly', async () => {
    const data = await fetchAllKeystaticData();
    
    expect(data.projectsList).toBeArray();
    expect(data.projectsList.length).toBe(0);
    expect(data.blogsList).toBeArray();
    expect(data.blogsList.length).toBe(0);
    expect(data.blogsTree.id).toBe('blog-root');
    expect(data.articlesTree.id).toBe('art-root'); // Updated to use real id from ContentTreeSetup
    
    expect(mockBlogsAll).toHaveBeenCalledTimes(1);
  });

  test('should correctly map raw curated project data to Project type and filter non-curated entries', async () => {
    mockProjectsAll.mockResolvedValueOnce([
      {
        slug: 'personal-data-center',
        entry: {
          title: 'Personal Data Center',
          summary: 'A curated local-first AI control plane',
          date: '2026-01-01',
          category: 'AI & MCP',
          githubUrl: 'https://github.com/test',
          featured: true,
          techStack: ['React', 'Bun']
        }
      },
      {
        slug: 'non-curated-draft',
        entry: {
          title: 'Hidden Draft',
          summary: 'Should not appear in curated list',
        }
      }
    ] as never[]);

    const data = await fetchAllKeystaticData();

    expect(data.projectsList.length).toBe(1);
    const p = data.projectsList[0];

    expect(p.id).toBe('personal-data-center');
    expect(p.slug).toBe('personal-data-center');
    expect(p.title).toBe('Personal Data Center');
    expect(p.description).toBe('A curated local-first AI control plane');
    expect(p.category).toBe('AI & MCP');
    expect(p.githubUrl).toBe('https://github.com/test');
    expect(p.repoUrl).toBeUndefined(); // internalAppRoute was omitted
    expect(p.featured).toBe(true);
    expect(p.techStack).toEqual(['React', 'Bun']);
  });

  test('should fallback to defaults when curated project fields are missing', async () => {
    mockProjectsAll.mockResolvedValueOnce([
      {
        slug: 'pr-gatekeeper-saas',
        entry: {} // Everything missing
      }
    ] as never[]);

    const data = await fetchAllKeystaticData();
    expect(data.projectsList.length).toBe(1);
    const p = data.projectsList[0];

    expect(p.title).toBe('');
    expect(p.category).toBe('AI & MCP');
    expect(p.featured).toBe(false);
    expect(p.techStack).toEqual([]);
  });

  test('should skip reading MDX content bodies when includeBody is false', async () => {
    const mockProjectContentLoader = mock(() => Promise.resolve('# Huge Project Body'));
    const mockArticleContentLoader = mock(() => Promise.resolve('# Huge Article Body'));

    mockProjectsAll.mockResolvedValueOnce([
      {
        slug: 'personal-data-center',
        entry: {
          title: 'Personal Data Center',
          summary: 'Summary only',
          date: '2026-01-01',
          category: 'AI & MCP',
          featured: true,
          techStack: ['Bun'],
          content: mockProjectContentLoader,
        },
      },
    ] as never[]);

    mockArticlesAll.mockResolvedValueOnce([
      {
        slug: 'perf-guide',
        entry: {
          title: 'Performance Guide',
          excerpt: 'Short excerpt',
          publishedAt: '2026-12-26',
          tags: ['perf'],
          readTime: '5 min read',
          content: mockArticleContentLoader,
        },
      },
    ] as never[]);

    const data = await fetchAllKeystaticData({ includeBody: false });

    expect(mockProjectContentLoader).not.toHaveBeenCalled();
    expect(mockArticleContentLoader).not.toHaveBeenCalled();
    expect(data.projectsList[0]?.content).toBe('');
    expect(data.projectsList[0]?.title).toBe('Personal Data Center');
    expect(data.articlesList.find((a) => a.slug === 'perf-guide')?.content).toBe('');
    expect(data.articlesList.find((a) => a.slug === 'perf-guide')?.excerpt).toBe('Short excerpt');
    expect(data.articlesTree.id).toBe('art-root');
    expect(data.blogsTree.id).toBe('blog-root');
  });
});
