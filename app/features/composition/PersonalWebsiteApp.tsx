"use client";

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';

const CommandPalette = dynamic(() => import('../../components/system/CommandPalette').then(mod => mod.CommandPalette), { ssr: false });
const ToastContainer = dynamic(() => import('../../components/system/ToastContainer').then(mod => mod.ToastContainer), { ssr: false });

import {
  FONTS,
  LOCALES,
  STYLES,
} from '../../models/theme/ThemeConfig';
import { notify, subscribeToToasts } from '../../services/system/notification/NotificationBridge';
import { SiteHeader } from '../../components/layout/SiteHeader';
import { SiteFooter } from '../../components/layout/SiteFooter';
import { useContentTabMapper } from './useContentTabMapper';

import { useTourCommandOrchestration } from './useTourCommandOrchestration';
import { getPathFromTab, normalizeTabId } from './tabRouting';
import { useThemeStore } from '../../store/useThemeStore';
import { useSessionStore } from '../../store/useSessionStore';
import type { CompositeNode } from '../../interfaces/content-tree';
import type { Article, Blog, Project } from '../../data/content';

type PersonalWebsiteAppProps = {
  initialTab?: string;
  initialDocParam?: string;
  initialProjectParam?: string;
  initialBlogParam?: string;
  initialArticleParam?: string;
  initialProjectsList: Project[];
  initialBlogsTree: CompositeNode;
  initialArticlesTree: CompositeNode;
  blogsList: Blog[];
  initialArticlesList?: Article[];
};

export function PersonalWebsiteApp({
  initialTab = 'home',
  initialDocParam,
  initialProjectParam,
  initialBlogParam,
  initialArticleParam,
  initialProjectsList,
  initialBlogsTree,
  initialArticlesTree,
  blogsList,
  initialArticlesList,
}: Readonly<PersonalWebsiteAppProps>) {
  const router = useRouter();
  const normalizedInitialTab = normalizeTabId(initialTab);

  const [activeTab, setActiveTab] = useState(normalizedInitialTab);

  const [prevInitialTab, setPrevInitialTab] = useState(initialTab);
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setActiveTab(normalizeTabId(initialTab));
  }

  const styleKey = useThemeStore((s) => s.styleKey);
  const fontKey = useThemeStore((s) => s.fontKey);
  const langKey = useThemeStore((s) => s.langKey);
  const setStyleKey = useThemeStore((s) => s.setStyleKey);
  const toggleDark = useThemeStore((s) => s.toggleDark);

  const isAdmin = useSessionStore((s) => s.isAdmin);
  const toggleRole = useSessionStore((s) => s.toggleRole);

  const setActiveTabWithoutNavigation = (tabId: string) => {
    setActiveTab(normalizeTabId(tabId));
  };

  const navigateToTab = (tabId: string) => {
    const resolvedTab = normalizeTabId(tabId);
    setActiveTabWithoutNavigation(resolvedTab);
    router.push(getPathFromTab(resolvedTab));
  };

  const currentStyle = STYLES[styleKey];
  const currentLang = LOCALES[langKey];
  const currentFont = FONTS[fontKey];
  const labels = currentLang.getLabels();

  const {
    activeNodeId,
    commands,
    isCommandOpen,
    closeCommandPalette,
  } = useTourCommandOrchestration({
    activeTab,
    styleKey,
    setTourTab: setActiveTabWithoutNavigation,
    setActiveTab: navigateToTab,
    setStyleKey,
    toggleDark,
    toggleRole,
    notify: (message, level) => notify.notify(message, level),
  });

  const content = useContentTabMapper({
    activeTab,
    selectedDocParam: initialDocParam,
    selectedProjectParam: initialProjectParam,
    selectedBlogParam: initialBlogParam,
    selectedArticleParam: initialArticleParam,
    currentStyle,
    labels,
    projectsList: initialProjectsList,
    blogsTree: initialBlogsTree,
    articlesTree: initialArticlesTree,
    blogsList,
    articlesList: initialArticlesList,
    isAdmin,
    activeNodeId,
    onNotify: notify.notify,
  });

  return (
    <div className={`${currentStyle.getMainLayoutClass()} ${currentFont.getFontClass()} relative min-h-screen overflow-x-hidden flex flex-col`}>
      <div className="relative z-10 bg-transparent flex-1 flex flex-col">
        <SiteHeader
          activeTab={activeTab}
          onNavigate={navigateToTab}
        />
        <main className="pt-8 flex-1 print:pt-0">{content}</main>
        <SiteFooter />
        <ToastContainer style={currentStyle} subscribe={subscribeToToasts} />

        {isCommandOpen ? (
          <CommandPalette
            commands={commands}
            isOpen={isCommandOpen}
            onClose={closeCommandPalette}
            style={currentStyle}
          />
        ) : null}
      </div>
    </div>
  );
}
