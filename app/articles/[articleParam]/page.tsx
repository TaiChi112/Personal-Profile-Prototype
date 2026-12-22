import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PersonalWebsiteApp } from '../../features/composition/PersonalWebsiteApp';
import { fetchAllKeystaticData } from '../../lib/content-fetcher';

function normalizeParam(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return decodeURIComponent(value ?? '').trim().toLowerCase();
}

export async function generateStaticParams() {
  const { articlesList } = await fetchAllKeystaticData();
  return articlesList.map((article) => ({ articleParam: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ articleParam: string }>;
}): Promise<Metadata> {
  const resolvedParams = await params;
  const normalized = normalizeParam(resolvedParams.articleParam);
  const { articlesList } = await fetchAllKeystaticData();
  const article = articlesList.find(
    (item) =>
      item.slug.trim().toLowerCase() === normalized ||
      item.id.trim().toLowerCase() === normalized,
  );

  if (!article) {
    return {};
  }

  return {
    title: `${article.title} | Writing`,
    description: article.excerpt,
  };
}

export default async function ArticleDetailPage({
  params,
}: {
  params: Promise<{ articleParam: string }>;
}) {
  const resolvedParams = await params;
  const articleParam = Array.isArray(resolvedParams.articleParam)
    ? resolvedParams.articleParam[0]
    : resolvedParams.articleParam;
  const normalized = normalizeParam(articleParam);

  const { projectsList, blogsTree, articlesTree, blogsList, articlesList } =
    await fetchAllKeystaticData();

  const matchingArticle = articlesList.find(
    (article) =>
      article.slug.trim().toLowerCase() === normalized ||
      article.id.trim().toLowerCase() === normalized,
  );

  if (!matchingArticle) {
    notFound();
  }

  return (
    <PersonalWebsiteApp
      initialTab="articles"
      initialArticleParam={matchingArticle.slug}
      initialProjectsList={projectsList}
      initialBlogsTree={blogsTree}
      initialArticlesTree={articlesTree}
      blogsList={blogsList}
      initialArticlesList={articlesList}
    />
  );
}
