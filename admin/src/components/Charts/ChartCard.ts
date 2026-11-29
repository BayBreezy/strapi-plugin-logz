import { styled } from "styled-components";

export const ChartCard = styled.div`
  background: ${({ theme }) => theme.colors.neutral0};
  border: 1px solid ${({ theme }) => theme.colors.neutral150};
  border-radius: 6px;
  width: 100%;
  min-height: 300px;
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 5px;
    padding: 20px 20px 30px;
    @media (max-width: 768px) {
      flex-direction: column;
      align-items: normal;
      gap: 10px;
    }
    .select {
      width: 120px;
      flex-shrink: 0;
      @media (max-width: 768px) {
        width: 100%;
      }
    }
    .content {
      display: flex;
      flex-direction: column;
      gap: 1px;
      .title {
        font-size: 18px;
        font-weight: bold;
        color: ${({ theme }) => theme.colors.neutral800};
      }
      .description {
        font-size: 14px;
        color: ${({ theme }) => theme.colors.neutral500};
      }
    }
  }
  .error {
    padding: 0 20px 20px;
    font-size: 14px;
    color: ${({ theme }) => theme.colors.danger600};
  }
`;
