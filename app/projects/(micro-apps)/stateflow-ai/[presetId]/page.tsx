import { notFound } from "next/navigation";
import { isPresetSlug } from "@/app/lib/stateflow/contracts";
import { StateFlowWorkbench } from "../components/StateFlowWorkbench";

interface PresetRouteProps {
  params: Promise<{
    presetId: string;
  }>;
}

export default async function StateFlowPresetPage({
  params,
}: PresetRouteProps) {
  const { presetId } = await params;

  if (presetId !== "custom" && !isPresetSlug(presetId)) {
    notFound();
  }

  return <StateFlowWorkbench initialPresetId={presetId} />;
}
