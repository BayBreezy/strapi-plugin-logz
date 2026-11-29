import { Badge } from "@strapi/design-system";
import { getStatusColors } from "../../utils/format";

/**
 * Status code colored by its class (2xx, 3xx, 4xx, 5xx)
 */
const StatusBadge = ({ status }: { status: number | null | undefined }) => (
  <Badge {...getStatusColors(status)}>{status ?? "–"}</Badge>
);

export default StatusBadge;
