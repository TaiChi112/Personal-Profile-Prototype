import { source } from "@/app/lib/source";
import { notFound } from "next/navigation";
import defaultMdxComponents from "fumadocs-ui/mdx";
import { Card } from "fumadocs-ui/components/card";
import { Tabs, Tab } from "fumadocs-ui/components/tabs";
import { Callout } from "fumadocs-ui/components/callout";
import { Mermaid } from "@/app/components/Mermaid";
import { Quiz } from "@/app/components/mdx/Quiz";
import { Playground } from "@/app/components/mdx/Playground";
import { DocsActionsDropdown } from "@/app/components/docs/DocsActionsDropdown";
import {
  BookOpen,
  Code2,
  Cpu,
  Database,
  FileCode,
  FileText,
  GitBranch,
  Globe,
  Layers,
  Layout,
  Lock,
  Rocket,
  Server,
  Settings,
  Shield,
  Sparkles,
  Terminal,
  Wrench,
  Zap,
} from "lucide-react";
import path from "path";
import fs from "fs/promises";
import {
  DocsPage,
  DocsBody,
  DocsDescription,
  DocsTitle,
} from "fumadocs-ui/page";

const DOC_CARD_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  BookOpen,
  Code2,
  Cpu,
  Database,
  FileCode,
  FileText,
  GitBranch,
  Globe,
  Layers,
  Layout,
  Lock,
  Rocket,
  Server,
  Settings,
  Shield,
  Sparkles,
  Terminal,
  Wrench,
  Zap,
};

interface CustomCardProps extends React.ComponentProps<typeof Card> {
  icon?: string | React.ReactNode;
}

const CustomCard = (props: CustomCardProps) => {
  let finalIcon = props.icon;

  if (typeof props.icon === 'string') {
    const IconComponent = DOC_CARD_ICONS[props.icon];
    if (IconComponent) {
      finalIcon = <IconComponent />;
    }
  }

  return <Card {...props} icon={finalIcon} />;
};

export default async function Page(props: Readonly<{
  params: Promise<{ slug?: string[], tab: string }>;
}>) {
  const params = await props.params;

  // Fetch docs page by URL slug and language (params.tab maps to lang)
  const page = source.getPage(params.slug, params.tab);

  // Return 404 when no matching markdown file exists
  if (!page) { notFound(); }

  const Mdx = page.data.body;

  let rawMarkdown = "";
  let githubEditUrl = "";
  let githubRawUrl = "";
  try {
    const pageFilePath = page.absolutePath;
    if (pageFilePath) {
      const filePath = path.join(/*turbopackIgnore: true*/ process.cwd(), pageFilePath);
      rawMarkdown = await fs.readFile(/*turbopackIgnore: true*/ filePath, "utf-8");
      githubEditUrl = `https://github.com/taichi112/personal-profile-prototype/edit/main/${pageFilePath}`;
      githubRawUrl = `https://raw.githubusercontent.com/taichi112/personal-profile-prototype/main/${pageFilePath}`;
    }
  } catch (e) {
    console.error("Failed to read raw markdown", e);
  }

  return (
    <DocsPage toc={page.data.toc} full={page.data.full}>
      <main className="container mx-auto py-8 px-4 sm:py-10 sm:px-6 max-w-4xl relative">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 mb-6">
          <div className="min-w-0 flex-1">
            <DocsTitle>{page.data.title}</DocsTitle>
            <DocsDescription>{page.data.description}</DocsDescription>
          </div>
          <div className="shrink-0 sm:mt-1">
            <DocsActionsDropdown markdownContent={rawMarkdown} githubEditUrl={githubEditUrl} githubRawUrl={githubRawUrl} title={page.data.title ?? "Documentation"} />
          </div>
        </div>
        {/* โซนแสดงผลเนื้อหา Markdown */}
        <DocsBody>
          <article className="prose prose-slate dark:prose-invert max-w-none">
            <Mdx components={{ ...defaultMdxComponents, Card: CustomCard, Mermaid, Quiz, Playground, Tabs, Tab, Callout }} />
          </article>
        </DocsBody>

        {githubEditUrl && (
          <div className="mt-12 pt-6 border-t border-fd-border flex justify-between items-center text-sm text-fd-muted-foreground">
            <a
              href={githubEditUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-fd-foreground flex items-center gap-2 transition-colors"
            >
              <GitBranch className="w-4 h-4" />
              Propose an edit on GitHub
            </a>
          </div>
        )}
      </main>
    </DocsPage>
  );
}

export const dynamicParams = false;

// ช่วย Build เป็น Static HTML ล่วงหน้าเพื่อความเร็ว
export async function generateStaticParams() {
  const params = await source.generateParams();
  return params.map(p => ({ ...p, tab: p.lang }));
}
