import { StatCard } from "@/app/components/primitives";

type MetricCardProps = {
  label: string;
  value: number;
  valueClassName: string;
};

/** Backward-compatible KPI card backed by shared StatCard primitive. */
export function MetricCard({ label, value, valueClassName }: MetricCardProps) {
  return (
    <StatCard
      tone="subtle"
      align="center"
      label={label}
      value={value}
      valueClassName={`text-3xl font-bold ${valueClassName}`}
    />
  );
}
