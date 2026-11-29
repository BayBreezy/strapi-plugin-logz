import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip, type PieLabelRenderProps } from "recharts";
import { useTheme } from "styled-components";
import { useChartData } from "../../hooks/useChartData";
import { useTr } from "../../hooks/useTr";
import { useLogzApi } from "../../services";
import type { FilterBy, RequestsOverTime } from "../../types";
import { formatNumber } from "../../utils/helpers";
import { ChartCard } from "./ChartCard";
import ChartHeader from "./ChartHeader";
import PeriodSelect from "./PeriodSelect";
import { getTooltipContentStyle, getTooltipItemStyle, getTooltipLabelStyle } from "./styles";

const colors = [
  "#f87171",
  "#fbbf24",
  "#34d399",
  "#60a5fa",
  "#818cf8",
  "#f472b6",
  "#f59e0b",
  "#16a34a",
  "#3b82f6",
  "#6366f1",
];

const RADIAN = Math.PI / 180;

/** Percentage label drawn inside each slice */
const renderLabel = ({
  cx,
  cy,
  midAngle = 0,
  innerRadius,
  outerRadius,
  percent = 0,
}: PieLabelRenderProps) => {
  // Hide the label on slices too small to fit it
  if (percent < 0.04) return null;
  const centerX = Number(cx);
  const inner = Number(innerRadius);
  const radius = inner + (Number(outerRadius) - inner) * 0.5;
  const x = centerX + radius * Math.cos(-midAngle * RADIAN);
  const y = Number(cy) + radius * Math.sin(-midAngle * RADIAN);

  return (
    <text x={x} y={y} fill="white" textAnchor={x > centerX ? "start" : "end"} dominantBaseline="central">
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
};

const MostAccessed = () => {
  const translate = useTr();
  const theme = useTheme();
  const api = useLogzApi();
  const [filterBy, setFilterBy] = useState<FilterBy>("week");
  const { data, error } = useChartData<RequestsOverTime>(api.mostAccessed, filterBy);

  return (
    <ChartCard>
      <ChartHeader
        title={translate("chart.mostAccessed.title")}
        description={translate("chart.mostAccessed.description", {
          period: translate(filterBy === "week" ? "chart.period.week" : "chart.period.month"),
        })}
        action={<PeriodSelect value={filterBy} onChange={setFilterBy} />}
      />
      {error && <p className="error">{translate("error.load")}</p>}
      <ResponsiveContainer minHeight="300px">
        <PieChart>
          <Pie
            stroke="rgba(255, 255, 255, 0.2)"
            data={data}
            dataKey="total"
            nameKey="name"
            labelLine={false}
            label={renderLabel}
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${entry.name}`} fill={colors[index % colors.length]} />
            ))}
          </Pie>
          <Tooltip
            separator=" "
            formatter={(value, name) => [formatNumber(Number(value)), name]}
            itemStyle={getTooltipItemStyle(theme)}
            contentStyle={getTooltipContentStyle(theme)}
            labelStyle={getTooltipLabelStyle(theme)}
          />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
};

export default MostAccessed;
