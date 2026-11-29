import React from "react";

interface ChartHeaderProps {
  title: string | React.ReactNode;
  description?: string | React.ReactNode;
  /** Element displayed on the right of the header (e.g. a select) */
  action?: React.ReactNode;
}

/**
 *  Data displayed above your chart
 */
const ChartHeader: React.FC<ChartHeaderProps> = ({ title, description, action }) => {
  return (
    <div className="header">
      <div className="content">
        {typeof title === "string" ? <h3 className="title">{title}</h3> : title}
        {typeof description === "string" ? <p className="description">{description}</p> : description}
      </div>
      {action && <div className="select">{action}</div>}
    </div>
  );
};

export default ChartHeader;
