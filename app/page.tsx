import { PersonalWebsiteApp } from './features/composition/PersonalWebsiteApp';
import { fetchAllKeystaticData } from './lib/content-fetcher';

export default async function PersonalWebsite() {
  const { projectsList, blogsTree, articlesTree, blogsList, articlesList } = await fetchAllKeystaticData({ includeBody: false });

  return (
    <PersonalWebsiteApp 
      initialTab="home" 
      initialProjectsList={projectsList}
      initialBlogsTree={blogsTree}
      initialArticlesTree={articlesTree}
      blogsList={blogsList}
      initialArticlesList={articlesList}
    />
  );
}