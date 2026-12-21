import { useMemo } from 'react';
import {
  MOCK_ARTICLES_FLAT,
  type Article,
  type Blog,
  type Project,
} from '../../data/content';
import type { CompositeNode } from '../../interfaces/content-tree';
import type { StyleFactory, UILabels } from '../../models/theme/ThemeConfig';
import type { EventType } from '../../services/system/notification/NotificationBridge';
import dynamic from 'next/dynamic';

const ArticlesSection = dynamic(() => import('../sections/ArticlesSection').then(mod => mod.ArticlesSection));
const BlogSection = dynamic(() => import('../sections/BlogSection').then(mod => mod.BlogSection));
const ContactSection = dynamic(() => import('../sections/ContactSection').then(mod => mod.ContactSection));
const HeroSection = dynamic(() => import('../sections/HeroSection').then(mod => mod.HeroSection));
const ProjectsSection = dynamic(() => import('../sections/ProjectsSection').then(mod => mod.ProjectsSection));
const ResumeSection = dynamic(() => import('../sections/ResumeSection').then(mod => mod.ResumeSection));

type UseContentTabMapperParams = {
  activeTab: string;
  selectedDocParam?: string;
  selectedProjectParam?: string;
  selectedBlogParam?: string;
  selectedArticleParam?: string;
  currentStyle: StyleFactory;
  labels: UILabels;
  projectsList: Project[];
  blogsTree: CompositeNode;
  articlesTree: CompositeNode;
  blogsList: Blog[];
  articlesList?: Article[];
  isAdmin: boolean;
  activeNodeId: string | null;
  onNotify: (message: string, level: EventType) => void;
};

export function useContentTabMapper({
  activeTab,
  selectedDocParam,
  selectedProjectParam,
  selectedBlogParam,
  selectedArticleParam,
  currentStyle,
  labels,
  projectsList,
  blogsTree,
  articlesTree,
  blogsList,
  articlesList = MOCK_ARTICLES_FLAT,
  isAdmin,
  activeNodeId,
  onNotify,
}: UseContentTabMapperParams) {
  void selectedDocParam;
  void blogsList;
  return useMemo(() => {
    switch (activeTab) {
      case 'home':
        return <HeroSection currentStyle={currentStyle} labels={labels} articlesList={articlesList} />;
      case 'projects':
        return (
          <ProjectsSection
            currentStyle={currentStyle}
            labels={labels}
            projectsList={projectsList}
            activeNodeId={activeNodeId}
            selectedProjectParam={selectedProjectParam}
            isAdmin={isAdmin}
            onNotify={onNotify}
          />
        );
      case 'articles':
        return (
          <ArticlesSection
            currentStyle={currentStyle}
            labels={labels}
            activeNodeId={activeNodeId}
            selectedArticleParam={selectedArticleParam}
            articlesTree={articlesTree}
            articlesList={articlesList}
            isAdmin={isAdmin}
            onNotify={onNotify}
          />
        );
      case 'blog':
        return (
          <BlogSection
            currentStyle={currentStyle}
            labels={labels}
            activeNodeId={activeNodeId}
            selectedBlogParam={selectedBlogParam}
            blogsTree={blogsTree}
            isAdmin={isAdmin}
            onNotify={onNotify}
          />
        );
      case 'resume':
        return <ResumeSection currentStyle={currentStyle} labels={labels} onNotify={onNotify} />;
      case 'contact':
        return <ContactSection currentStyle={currentStyle} labels={labels} onNotify={onNotify} />;
      default:
        return <HeroSection currentStyle={currentStyle} labels={labels} articlesList={articlesList} />;
    }
  }, [
    activeTab,
    activeNodeId,
    articlesList,
    currentStyle,
    isAdmin,
    labels,
    onNotify,
    projectsList,
    blogsTree,
    articlesTree,
    selectedArticleParam,
    selectedBlogParam,
    selectedProjectParam,
  ]);
}
