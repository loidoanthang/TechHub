import {
  Pagination,
  type PaginationProps,
} from "@/components/shared/Pagination";

export type AdminTablePaginationProps = PaginationProps;

export function AdminTablePagination(props: AdminTablePaginationProps) {
  if (props.variant === "top-mini") {
    return null;
  }
  return <Pagination {...props} />;
}
