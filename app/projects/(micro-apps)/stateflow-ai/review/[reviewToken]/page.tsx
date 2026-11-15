import type { Metadata } from "next";
import { ClientApprovalPortal } from "../../components/ClientApprovalPortal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Client Change-Order Approval Portal | StateFlow AI",
  description:
    "Interactive scope diff inspection, inline architectural review, and digital change-order sign-off.",
};

interface ReviewPortalPageProps {
  params: Promise<{
    reviewToken: string;
  }>;
}

export default async function ClientReviewPortalPage({
  params,
}: ReviewPortalPageProps) {
  const { reviewToken } = await params;
  return <ClientApprovalPortal reviewToken={reviewToken} />;
}
