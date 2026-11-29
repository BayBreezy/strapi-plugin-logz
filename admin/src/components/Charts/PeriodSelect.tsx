import { SingleSelect, SingleSelectOption } from "@strapi/design-system";
import { useTr } from "../../hooks/useTr";
import type { FilterBy } from "../../types";

interface PeriodSelectProps {
  value: FilterBy;
  onChange: (value: FilterBy) => void;
}

/**
 * Select used to switch a chart between the last 7 days and the last 7 months
 */
const PeriodSelect = ({ value, onChange }: PeriodSelectProps) => {
  const translate = useTr();
  return (
    <SingleSelect
      aria-label={translate("chart.period.label")}
      value={value}
      onChange={(v: string | number) => onChange(v === "month" ? "month" : "week")}
    >
      <SingleSelectOption value="week">{translate("week")}</SingleSelectOption>
      <SingleSelectOption value="month">{translate("month")}</SingleSelectOption>
    </SingleSelect>
  );
};

export default PeriodSelect;
