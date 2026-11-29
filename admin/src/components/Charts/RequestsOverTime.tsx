import { useState } from "react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useTheme } from "styled-components";
import { useChartData } from "../../hooks/useChartData";
import { useTr } from "../../hooks/useTr";
import { useLogzApi } from "../../services";
import type { FilterBy, RequestsOverTime as RequestsOverTimeData } from "../../types";
import { formatNumber } from "../../utils/helpers";
import { ChartCard } from "./ChartCard";
import ChartHeader from "./ChartHeader";
import PeriodSelect from "./PeriodSelect";
import {
  getAxisTickStyle,
  getTooltipContentStyle,
  getTooltipCursorStyle,
  getTooltipItemStyle,
  getTooltipLabelStyle,
} from "./styles";

const RequestsOverTime = () => {
  const translate = useTr();
  const theme = useTheme();
  const api = useLogzApi();
  const [filterBy, setFilterBy] = useState<FilterBy>("week");
  const { data, error } = useChartData<RequestsOverTimeData>(api.requestsOverTime, filterBy);
  // The API returns the most recent period first
  const chartData = [...data].reverse();

  return (
    <ChartCard style={{ marginTop: "20px" }}>
      <ChartHeader
        title={translate("chart.apiRequestOverTime.title")}
        description={translate("chart.apiRequestOverTime.description", {
          period: translate(filterBy === "week" ? "chart.period.week" : "chart.period.month"),
        })}
        action={<PeriodSelect value={filterBy} onChange={setFilterBy} />}
      />
      {error && <p className="error">{translate("error.load")}</p>}
      <ResponsiveContainer minHeight="300px">
        <LineChart margin={{ top: 5, right: 20, left: 0, bottom: 5 }} data={chartData}>
          <Line
            type="monotone"
            dataKey="total"
            name={translate("chart.tooltip.requests")}
            stroke={theme.colors.primary600}
          />
          <XAxis tick={getAxisTickStyle(theme)} stroke={theme.colors.neutral300} dataKey="name" />
          <YAxis stroke={theme.colors.neutral300} tick={getAxisTickStyle(theme)} allowDecimals={false} />
          <Tooltip
            cursor={getTooltipCursorStyle(theme)}
            separator=" "
            formatter={(value, name) => [formatNumber(Number(value)), name]}
            itemStyle={getTooltipItemStyle(theme)}
            contentStyle={getTooltipContentStyle(theme)}
            labelStyle={getTooltipLabelStyle(theme)}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
};

export default RequestsOverTime;
