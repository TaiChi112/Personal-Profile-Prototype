import {
  MOCK_ARTICLES_FLAT,
  MOCK_PROJECTS,
  type Article,
  type Blog,
  type ExternalVideoData,
  type PodcastEpisode,
  type Project,
} from "../../data/content";
import type {
  CompositeNode,
  LayoutStyleType,
  LeafNode,
  UnifiedContentItem,
} from "../../interfaces/content-tree";

const PROJECT_REPO_BY_TITLE: Record<string, string> = {
  "Personal Website (Design Pattern Playground)":
    "https://github.com/TaiChi112/Personal-Profile-Prototype",
  "AI-Powered Phygital Icebreaker Platform":
    "https://github.com/TaiChi112/CS-ICEbreaker-HUB",
  "Project Scaffolding CLI Tool (MVP)":
    "https://github.com/TaiChi112/Project-Scaffolding-CLI-Tool",
  "AI-Powered Manga OCR and Translation Pipeline (HITL)":
    "https://github.com/TaiChi112/Converter-Mange-OCR",
  "Universal Academic Portfolio System (UAPs)":
    "https://github.com/TaiChi112/UAPs",
  "Google Calendar AI Agent (MCP)":
    "https://github.com/TaiChi112/SDLC_HUB_PROTOTYPE",
};

const toSlug = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9\s-]/g, "")
    .replaceAll(/\s+/g, "-")
    .replaceAll(/-+/g, "-");

const getProjectRepositoryLink = (project: Project) => {
  const mappedLink = PROJECT_REPO_BY_TITLE[project.title];
  if (mappedLink) {
    return mappedLink;
  }

  if (
    typeof project.githubUrl === "string" &&
    /^https?:\/\//i.test(project.githubUrl)
  ) {
    return project.githubUrl;
  }
  
  if (typeof project.repoUrl === "string") {
    return project.repoUrl;
  }
};

export const adaptProjectToUnified = (
  project: Project,
): UnifiedContentItem => ({
  id: `proj-${project.id}`,
  type: "project",
  slug: toSlug(project.title),
  title: project.title,
  description: project.description,
  date: project.date,
  imageUrl: project.thumbnail,
  meta: project.techStack,
  actionLink: getProjectRepositoryLink(project),
  decorations: project.featured ? ["featured"] : [],
  isLocked: project.title.includes("Merchant"),
});

export const adaptBlogToUnified = (blog: Blog): UnifiedContentItem => ({
  id: `blog-${blog.id}`,
  type: "blog",
  slug: blog.slug,
  title: blog.title,
  description: blog.summary,
  date: blog.date,
  imageUrl: blog.coverImage,
  meta: [blog.category],
  actionLink: "#",
});

export const adaptVideoToUnified = (
  video: ExternalVideoData,
): UnifiedContentItem => ({
  id: `vid-${video.videoId}`,
  type: "video",
  title: video.headline,
  description: video.descriptionSnippet,
  date: new Date(video.published_timestamp).toISOString().split("T")[0],
  imageUrl: video.thumbnail_high,
  meta: [`${video.views} views`],
  actionLink: "#",
  decorations: video.views > 10_000 ? ["popular", "hot"] : [],
});

export const adaptArticleToUnified = (
  article: Article,
): UnifiedContentItem => ({
  id: `art-${article.id}`,
  type: "article",
  slug: article.slug,
  title: article.title,
  description: article.excerpt,
  date: article.publishedAt,
  meta: article.tags,
  actionLink: "#",
  isLocked: article.tags.includes("Advanced"),
});

export const adaptPodcastToUnified = (
  podcast: PodcastEpisode,
): UnifiedContentItem => ({
  id: `pod-${podcast.id}`,
  type: "podcast",
  title: podcast.title,
  description: podcast.description,
  date: podcast.date,
  meta: [podcast.duration, ...podcast.tags],
  actionLink: "#",
  decorations: ["new"],
});

class ContentBuilder {
  private readonly root: CompositeNode;
  private currentContainer: CompositeNode;
  private readonly stack: CompositeNode[] = [];

  constructor(
    id: string,
    layoutStyle: LayoutStyleType = "column",
    title?: string,
    data?: UnifiedContentItem,
  ) {
    this.root = {
      id,
      type: "container",
      layoutStyle,
      title,
      children: [],
      data,
    };
    this.currentContainer = this.root;
    this.stack.push(this.root);
  }

  addContainer(
    id: string,
    layoutStyle: LayoutStyleType,
    title?: string,
    data?: UnifiedContentItem,
  ): this {
    const newContainer: CompositeNode = {
      id,
      type: "container",
      layoutStyle,
      title,
      children: [],
      data,
    };
    this.currentContainer.children.push(newContainer);
    this.stack.push(this.currentContainer);
    this.currentContainer = newContainer;
    return this;
  }

  addItem(item: UnifiedContentItem): this {
    const leaf: LeafNode = { id: `leaf-${item.id}`, type: "item", data: item };
    this.currentContainer.children.push(leaf);
    return this;
  }

  up(): this {
    if (this.stack.length > 0) {
      this.currentContainer = this.stack.pop()!;
    }
    return this;
  }

  build(): CompositeNode {
    return this.root;
  }
}

// .addContainer('ai-chat', 'list', 'AI Chat System', { ...adaptProjectToUnified(MOCK_PROJECTS[3]), decorations: ['sponsor'] })
// .addItem(adaptProjectToUnified(MOCK_PROJECTS[4]))
// .up()
// .addContainer('test', 'grid', 'test', { ...adaptProjectToUnified(MOCK_PROJECTS[6]), decorations: ['featured'] })
// .addItem(adaptProjectToUnified(MOCK_PROJECTS[4]))
// .addItem(adaptProjectToUnified(MOCK_PROJECTS[1]))
// .up()
export async function getProjectsTree(articles: Article[], blogs: Blog[]): Promise<CompositeNode> {
  void articles;
  void blogs;
  const builder = new ContentBuilder(
    "proj-root",
    "column",
    "Case Studies",
  );

  for (const project of MOCK_PROJECTS.slice(0, 6)) {
    builder.addItem(adaptProjectToUnified(project));
  }

  return builder.build();
}

export async function getBlogsTree(articles: Article[], blogs: Blog[]): Promise<CompositeNode> {
  const builder = new ContentBuilder(
    "blog-root",
    "column",
    "Writing",
  );

  if (blogs.length > 0) {
    for (const blog of blogs) {
      builder.addItem(adaptBlogToUnified(blog));
    }
  } else {
    for (const article of articles) {
      builder.addItem(adaptArticleToUnified(article));
    }
  }

  return builder.build();
}

export async function getArticlesTree(articles: Article[], blogs: Blog[]): Promise<CompositeNode> {
  void blogs;
  const builder = new ContentBuilder(
    "art-root",
    "grid",
    "Writing",
  );

  const items = articles.length > 0 ? articles : MOCK_ARTICLES_FLAT;
  for (const article of items) {
    builder.addItem(adaptArticleToUnified(article));
  }

  return builder.build();
}
