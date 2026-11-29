import { Box, Button, Flex, Grid, Loader, Modal, Typography } from "@strapi/design-system";
import { useEffect, useState } from "react";
import { useIntl } from "react-intl";
import { styled } from "styled-components";
import { useTr } from "../../hooks/useTr";
import { useLogzApi } from "../../services";
import type { LogDetails } from "../../types";
import { formatDuration, formatJson, getRequester } from "../../utils/format";
import StatusBadge from "./StatusBadge";

const Code = styled.pre`
  margin: 0;
  padding: 12px;
  max-height: 320px;
  overflow: auto;
  border-radius: 4px;
  border: 1px solid ${({ theme }) => theme.colors.neutral150};
  background: ${({ theme }) => theme.colors.neutral100};
  color: ${({ theme }) => theme.colors.neutral800};
  font-family: "SF Mono", SFMono-Regular, ui-monospace, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
`;

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <Flex direction="column" alignItems="flex-start" gap={1}>
    <Typography variant="sigma" textColor="neutral600">
      {label}
    </Typography>
    <Typography textColor="neutral800" style={{ wordBreak: "break-all" }}>
      {children}
    </Typography>
  </Flex>
);

interface LogDetailsModalProps {
  /** Id of the log to show, the modal is closed when null */
  logId: number | null;
  onClose: () => void;
}

/**
 * Modal showing everything stored for a log
 */
const LogDetailsModal = ({ logId, onClose }: LogDetailsModalProps) => {
  const translate = useTr();
  const { formatDate } = useIntl();
  const api = useLogzApi();
  const [log, setLog] = useState<LogDetails | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (logId === null) return;
    let active = true;
    setLog(null);
    setError(false);
    api
      .getLog(logId)
      .then((data) => active && setLog(data))
      .catch(() => active && setError(true));
    return () => {
      active = false;
    };
  }, [api, logId]);

  const requester = log ? getRequester(log) : null;
  const data = log ? formatJson(log.data) : "";
  const requestBody = log ? formatJson(log.requestBody) : "";

  return (
    <Modal.Root open={logId !== null} onOpenChange={(open: boolean) => !open && onClose()}>
      <Modal.Content>
        <Modal.Header>
          <Modal.Title>{translate("logs.details.title")}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Typography textColor="danger600">{translate("logs.details.error")}</Typography>}
          {!log && !error && (
            <Flex justifyContent="center" padding={6}>
              <Loader small>{translate("logs.loading")}</Loader>
            </Flex>
          )}
          {log && (
            <Flex direction="column" alignItems="stretch" gap={6}>
              <Grid.Root gap={5}>
                <Grid.Item col={6} s={12}>
                  <Field label={translate("logs.column.date")}>
                    {formatDate(log.createdAt, { dateStyle: "medium", timeStyle: "medium" })}
                  </Field>
                </Grid.Item>
                <Grid.Item col={6} s={12}>
                  <Field label={translate("logs.column.status")}>
                    <StatusBadge status={log.statusCode} />
                  </Field>
                </Grid.Item>
                <Grid.Item col={6} s={12}>
                  <Field label={translate("logs.column.action")}>{log.action ?? "–"}</Field>
                </Grid.Item>
                <Grid.Item col={6} s={12}>
                  <Field label={translate("logs.column.duration")}>{formatDuration(log.duration)}</Field>
                </Grid.Item>
                <Grid.Item col={12}>
                  <Field label={translate("logs.column.request")}>
                    {log.method} {log.url}
                  </Field>
                </Grid.Item>
                <Grid.Item col={6} s={12}>
                  <Field label={translate("logs.column.user")}>
                    {requester?.type === "user" ? requester.label : "–"}
                  </Field>
                </Grid.Item>
                <Grid.Item col={6} s={12}>
                  <Field label={translate("logs.column.apiToken")}>{log.apiToken ?? "–"}</Field>
                </Grid.Item>
                <Grid.Item col={6} s={12}>
                  <Field label={translate("logs.column.ip")}>{log.ip ?? "–"}</Field>
                </Grid.Item>
                <Grid.Item col={6} s={12}>
                  <Field label={translate("logs.column.userAgent")}>{log.userAgent ?? "–"}</Field>
                </Grid.Item>
              </Grid.Root>
              <Box>
                <Typography variant="sigma" textColor="neutral600" tag="p" style={{ marginBottom: 8 }}>
                  {translate("logs.details.data")}
                </Typography>
                {data ? (
                  <Code>{data}</Code>
                ) : (
                  <Typography textColor="neutral600">{translate("logs.details.empty")}</Typography>
                )}
              </Box>
              {requestBody && (
                <Box>
                  <Typography variant="sigma" textColor="neutral600" tag="p" style={{ marginBottom: 8 }}>
                    {translate("logs.details.requestBody")}
                  </Typography>
                  <Code>{requestBody}</Code>
                </Box>
              )}
            </Flex>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Modal.Close>
            <Button variant="tertiary">{translate("logs.details.close")}</Button>
          </Modal.Close>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
};

export default LogDetailsModal;
