import { ResumeSection } from "@/app/features/sections/ResumeSection";
import { getServerSession } from "@/lib/auth-session";
import { getPublishedResume, getResumeVersionById } from "@/lib/resume/repository";

export const dynamic = "force-dynamic";

interface ResumePageProps {
  searchParams: Promise<{ versionId?: string }>;
}

export default async function ResumePage({ searchParams }: ResumePageProps) {
  const resolved = await searchParams;
  const requestedVersionId = typeof resolved.versionId === "string" ? resolved.versionId.trim() : "";

  if (requestedVersionId) {
    const session = await getServerSession();
    if (session?.user?.role === "admin") {
      let preview = null;
      try {
        preview = await getResumeVersionById(requestedVersionId);
      } catch (error) {
        console.warn("[resume-page] Admin preview lookup failed, falling back to published:", error);
      }
      if (preview) {
        const banner = preview.isPublished
          ? null
          : `Previewing Version v${preview.versionNumber} (Not Published)`;
        return <ResumeSection initialBundle={preview.data} previewBanner={banner} />;
      }
    }
  }

  const published = await getPublishedResume();
  return <ResumeSection initialBundle={published.bundle} />;
}
