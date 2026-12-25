import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth-session";
import { isKeystaticRuntimeAvailable } from "../../../keystatic.config";
import KeystaticApp from "../keystatic";

export const dynamic = "force-dynamic";

export default async function Page() {
  if (!isKeystaticRuntimeAvailable()) {
    return null;
  }

  const session = await getServerSession();
  if (!session?.user) {
    redirect("/admin");
  }

  if (session.user.role !== "admin") {
    return null;
  }

  return <KeystaticApp />;
}
