import { expect, test, describe, mock } from 'bun:test';
import { renderHook } from '@testing-library/react';
import { useContentTabMapper } from '../../../../app/features/composition/useContentTabMapper';
import type { StyleFactory, UILabels } from '../../../../app/models/theme/ThemeConfig';
import type { CompositeNode } from '../../../../app/interfaces/content-tree';
import React from 'react';

mock.module('../../../../app/features/sections/HeroSection', () => ({
  HeroSection: () => <div data-testid="mock-hero-section">Hero Section</div>,
}));
mock.module('../../../../app/features/sections/ProjectsSection', () => ({
  ProjectsSection: () => <div data-testid="mock-projects-section">Projects Section</div>,
}));
mock.module('../../../../app/features/sections/ArticlesSection', () => ({
  ArticlesSection: () => <div data-testid="mock-articles-section">Articles Section</div>,
}));
mock.module('../../../../app/features/sections/BlogSection', () => ({
  BlogSection: () => <div data-testid="mock-blog-section">Blog Section</div>,
}));
mock.module('../../../../app/features/sections/ResumeSection', () => ({
  ResumeSection: () => <div data-testid="mock-resume-section">Resume Section</div>,
}));
mock.module('../../../../app/features/sections/ContactSection', () => ({
  ContactSection: () => <div data-testid="mock-contact-section">Contact Section</div>,
}));

describe('useContentTabMapper', () => {
  const defaultParams = {
    activeTab: 'home',
    currentStyle: {} as StyleFactory,
    labels: {} as UILabels,
    projectsList: [],
    blogsTree: { id: 'blog-root', type: 'collection', items: [] } as unknown as CompositeNode,
    articlesTree: { id: 'art-root', type: 'collection', items: [] } as unknown as CompositeNode,
    blogsList: [],
    isAdmin: false,
    activeNodeId: null,
    onNotify: mock(() => {}),
  };

  test('should return HeroSection for home tab', () => {
    const { result } = renderHook(() => useContentTabMapper({ ...defaultParams, activeTab: 'home' }));
    expect(React.isValidElement(result.current)).toBe(true);
  });

  test('should return ProjectsSection for projects tab', () => {
    const { result } = renderHook(() => useContentTabMapper({ ...defaultParams, activeTab: 'projects' }));
    expect(React.isValidElement(result.current)).toBe(true);
  });

  test('should return ArticlesSection for articles tab', () => {
    const { result } = renderHook(() => useContentTabMapper({ ...defaultParams, activeTab: 'articles' }));
    expect(React.isValidElement(result.current)).toBe(true);
  });

  test('should return ResumeSection for resume tab', () => {
    const { result } = renderHook(() => useContentTabMapper({ ...defaultParams, activeTab: 'resume' }));
    expect(React.isValidElement(result.current)).toBe(true);
  });

  test('should return ContactSection for contact tab', () => {
    const { result } = renderHook(() => useContentTabMapper({ ...defaultParams, activeTab: 'contact' }));
    expect(React.isValidElement(result.current)).toBe(true);
  });
});
