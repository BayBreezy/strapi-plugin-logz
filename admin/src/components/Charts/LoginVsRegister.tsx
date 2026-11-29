import { useState } from "react";
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { useTheme } from "styled-components";
import { useChartData } from "../../hooks/useChartData";
import { useTr } from "../../hooks/useTr";
import { useLogzApi } from "../../services";
import type { FilterBy, LoginVsRegister as LoginVsRegisterData } from "../../types";
import { formatNumber } from "../../utils/helpers";
import { ChartCard } from "./ChartCard";
import ChartHeader from "./ChartHeader";
import PeriodSelect from "./PeriodSelect";
import {
  getAxisTickStyle,
  getTooltipContentStyle,
  getTooltipItemStyle,
  getTooltipLabelStyle,
} from "./styles";

const LoginVsRegister = () => {
  const translate = useTr();
  const theme = useTheme();
  const api = useLogzApi();
  const [filterBy, setFilterBy] = useState<FilterBy>("week");
  const { data, error } = useChartData<LoginVsRegisterData>(api.loginVsRegister, filterBy);
  // The API returns the most recent period first
  const chartData = [...data].reverse();

  return (
    <ChartCard>
      <ChartHeader
        title={translate("chart.loginVsRegister.title")}
        description={translate("chart.loginVsRegister.description", {
          period: translate(filterBy === "week" ? "chart.period.week" : "chart.period.month"),
        })}
        action={<PeriodSelect value={filterBy} onChange={setFilterBy} />}
      />
      {error && <p className="error">{translate("error.load")}</p>}
      <ResponsiveContainer minHeight="300px">
        <BarChart data={chartData}>
          <Bar radius={[4, 4, 0, 0]} dataKey="login" name={translate("chart.login")} fill="#0ea5e9" />
          <Bar radius={[4, 4, 0, 0]} dataKey="register" name={translate("chart.register")} fill="#eab308" />
          <XAxis tick={getAxisTickStyle(theme)} stroke={theme.colors.neutral300} dataKey="name" />
          <Legend wrapperStyle={{ fontSize: "13px", color: theme.colors.neutral600 }} />
          <Tooltip
            cursor={{ fill: "rgba(109, 109, 109, 0.1)" }}
            separator=" "
            formatter={(value, name) => [formatNumber(Number(value)), name]}
            itemStyle={getTooltipItemStyle(theme)}
            contentStyle={getTooltipContentStyle(theme)}
            labelStyle={getTooltipLabelStyle(theme)}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
};

export default LoginVsRegister;
