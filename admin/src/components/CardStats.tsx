import { Grid } from "@strapi/design-system";
import { Key, Server, User, WarningCircle } from "@strapi/icons";
import { useEffect, useState } from "react";
import { styled } from "styled-components";
import { useTr } from "../hooks/useTr";
import { useLogzApi } from "../services";
import type { DashboardStat, DashboardTotal } from "../types";
import { formatNumber } from "../utils/helpers";

const StatCard = styled.div`
  background: ${({ theme }) => theme.colors.neutral0};
  border: 1px solid ${({ theme }) => theme.colors.neutral150};
  border-radius: 6px;
  width: 100%;
  padding: 20px;
  transition: box-shadow 0.3s ease;

  .title {
    font-size: 36px;
    font-weight: bold;
    color: ${({ theme }) => theme.colors.neutral800};
  }

  .description {
    font-size: 15px;
    text-transform: capitalize;
    font-weight: 500;
    color: ${({ theme }) => theme.colors.neutral500};
  }

  .icon {
    margin-bottom: 14px;
    display: flex;
    justify-content: center;
    align-items: center;
    height: 52px;
    width: 52px;
    border-radius: 8px;
    border: 1px solid ${({ theme }) => theme.colors.neutral150};
    color: ${({ theme }) => theme.colors.neutral700};
    svg {
      width: 24px;
      height: 24px;
      fill: currentColor;
    }
  }
`;

const CardStats = () => {
  const translate = useTr();
  const api = useLogzApi();
  const [totals, setTotals] = useState<DashboardTotal | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getDashboardTotals()
      .then((data) => {
        if (active) setTotals(data);
      })
      .catch(() => {
        // The charts display their own errors, the cards simply stay empty
      });
    return () => {
      active = false;
    };
  }, [api]);

  if (!totals) return null;

  const stats: DashboardStat[] = [
    { value: totals.totalRequests, description: translate("stats.totalApiCalls"), icon: Server },
    { value: totals.totalLoginRequests, description: translate("stats.totalLoginRequests"), icon: Key },
    {
      value: totals.totalRegisterRequests,
      description: translate("stats.totalRegisterRequests"),
      icon: User,
    },
    {
      value: totals.totalErrorRequests,
      description: translate("stats.totalErrorRequests"),
      icon: WarningCircle,
    },
  ];

  return (
    <Grid.Root gap={5}>
      {stats.map(({ value, description, icon: Icon }) => (
        <Grid.Item key={description} xs={12} m={6} col={3}>
          <StatCard>
            <div className="icon" aria-hidden>
              <Icon />
            </div>
            <p className="description">{description}</p>
            <h3 className="title">{formatNumber(value)}</h3>
          </StatCard>
        </Grid.Item>
      ))}
    </Grid.Root>
  );
};

export default CardStats;
