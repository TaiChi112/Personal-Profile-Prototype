import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PersonalWebsiteApp } from "@/app/features/composition/PersonalWebsiteApp";
import { fetchAllKeystaticData } from "@/app/lib/content-fetcher";

function normalizeParam(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return decodeURIComponent(value ?? "").trim().toLowerCase();
}

export async function generateStaticParams() {
  const { projectsList } = await fetchAllKeystaticData({ includeBody: false });
  return projectsList.map((project) => ({
    projectParam: project.slug ?? project.id,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ projectParam: string }>;
}): Promise<Metadata> {
  const resolvedParams = await params;
  const normalized = normalizeParam(resolvedParams.projectParam);
  const { projectsList } = await fetchAllKeystaticData({ includeBody: false });
  const project = projectsList.find(
    (item) =>
      (item.slug ?? item.id).trim().toLowerCase() === normalized ||
      item.id.trim().toLowerCase() === normalized,
  );

  if (!project) {
    return {};
  }

  return {
    title: `${project.title} | Projects`,
    description: project.description,
  };
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ projectParam: string }>;
}) {
  const resolvedParams = await params;
  const projectParam = Array.isArray(resolvedParams.projectParam)
    ? resolvedParams.projectParam[0]
    : resolvedParams.projectParam;
  const normalized = normalizeParam(projectParam);

  const { projectsList, blogsTree, articlesTree, blogsList, articlesList } =
    await fetchAllKeystaticData();

  const matchingProject = projectsList.find(
    (project) =>
      (project.slug ?? project.id).trim().toLowerCase() === normalized ||
      project.id.trim().toLowerCase() === normalized,
  );

  if (!matchingProject) {
    notFound();
  }

  return (
    <PersonalWebsiteApp
      initialTab="projects"
      initialProjectParam={matchingProject.slug ?? matchingProject.id}
      initialProjectsList={projectsList}
      initialBlogsTree={blogsTree}
      initialArticlesTree={articlesTree}
      blogsList={blogsList}
      initialArticlesList={articlesList}
    />
  );
}
