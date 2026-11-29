import { Button, DatePicker, Dialog, Field, Tooltip, Typography } from "@strapi/design-system";
import { Download } from "@strapi/icons";
import { useNotification } from "@strapi/strapi/admin";
import dayjs from "dayjs";
import { useState } from "react";
import { useTr } from "../hooks/useTr";
import { useLogzApi } from "../services";

const DownloadLogs = () => {
  const translate = useTr();
  const api = useLogzApi();
  const { toggleNotification } = useNotification();
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);
  // Default to the last month of logs
  const [startDate, setStartDate] = useState<Date | undefined>(dayjs().subtract(1, "month").toDate());
  const [endDate, setEndDate] = useState<Date | undefined>(dayjs().toDate());
  const invalidRange = !!startDate && !!endDate && dayjs(startDate).isAfter(endDate, "day");

  const handleDownload = async () => {
    setLoading(true);
    try {
      await api.downloadLogs({ start: startDate, end: endDate });
      toggleNotification({
        type: "success",
        title: translate("success"),
        message: translate("success.download"),
      });
      setShowModal(false);
    } catch (error) {
      toggleNotification({
        type: "danger",
        title: translate("error"),
        message: translate("error.download"),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Dialog.Root open={showModal} onOpenChange={setShowModal}>
        <Dialog.Content>
          <Dialog.Header>{translate("download.title")}</Dialog.Header>
          <Dialog.Body style={{ alignItems: "normal" }}>
            <Typography tag="p" variant="delta" style={{ marginBottom: "12px" }}>
              {translate("download.description")}
            </Typography>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <Field.Root hint={translate("startDate.hint")}>
                <Field.Label>{translate("startDate.label")}</Field.Label>
                <DatePicker
                  value={startDate}
                  onChange={(date?: Date) => setStartDate(date)}
                  onClear={() => setStartDate(undefined)}
                />
                <Field.Error />
                <Field.Hint />
              </Field.Root>
              <Field.Root
                hint={translate("endDate.hint")}
                error={invalidRange ? translate("error.invalidRange") : undefined}
              >
                <Field.Label>{translate("endDate.label")}</Field.Label>
                <DatePicker
                  value={endDate}
                  onChange={(date?: Date) => setEndDate(date)}
                  onClear={() => setEndDate(undefined)}
                />
                <Field.Error />
                <Field.Hint />
              </Field.Root>
            </div>
          </Dialog.Body>
          <Dialog.Footer>
            <Dialog.Cancel>
              <Button fullWidth variant="tertiary">
                {translate("cancel")}
              </Button>
            </Dialog.Cancel>
            <Button
              onClick={handleDownload}
              startIcon={<Download />}
              loading={loading}
              disabled={invalidRange}
              fullWidth
            >
              {translate("download")}
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Root>
      <Tooltip label={translate("home.cta.tooltip")}>
        <Button onClick={() => setShowModal(true)} startIcon={<Download />}>
          {translate("home.cta")}
        </Button>
      </Tooltip>
    </>
  );
};

export default DownloadLogs;
