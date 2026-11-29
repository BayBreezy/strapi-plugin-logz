import { Button, Divider, Flex, Grid, type StrapiTheme } from "@strapi/design-system";
import { List } from "@strapi/icons";
import { Layouts, Page } from "@strapi/strapi/admin";
import { useNavigate } from "react-router-dom";
import CardStats from "../components/CardStats";
import LoginVsRegister from "../components/Charts/LoginVsRegister";
import MostAccessed from "../components/Charts/MostAccessed";
import RequestsOverTime from "../components/Charts/RequestsOverTime";
import DownloadLogs from "../components/DownloadLogs";
import { useTr } from "../hooks/useTr";
import { PLUGIN_ID } from "../pluginId";

declare module "styled-components" {
  export interface DefaultTheme extends StrapiTheme {}
}

const HomePage = () => {
  const translate = useTr();
  const navigate = useNavigate();

  return (
    <Page.Main>
      <Page.Title>{translate("name")}</Page.Title>
      <Layouts.Header
        id="title"
        title={translate("title")}
        subtitle={translate("description")}
        primaryAction={
          <Flex gap={2}>
            <Button
              variant="secondary"
              startIcon={<List />}
              onClick={() => navigate(`/plugins/${PLUGIN_ID}/logs`)}
            >
              {translate("logs.open")}
            </Button>
            <DownloadLogs />
          </Flex>
        }
      />

      <Layouts.Content>
        <Divider style={{ margin: "10px auto 30px" }} />
        <CardStats />
        <RequestsOverTime />
        <Grid.Root gap={5} style={{ margin: "30px auto" }}>
          <Grid.Item xs={12} m={6}>
            <LoginVsRegister />
          </Grid.Item>
          <Grid.Item xs={12} m={6}>
            <MostAccessed />
          </Grid.Item>
        </Grid.Root>
      </Layouts.Content>
    </Page.Main>
  );
};

export { HomePage };
