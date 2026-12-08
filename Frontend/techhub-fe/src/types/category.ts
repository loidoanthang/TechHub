import { CategoryAttributeDataType, CategoryStatus } from "./enums";

export interface CategorySummaryResponse {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  status?: CategoryStatus;
  attributesCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryAttributeResponse {
  id: string;
  name: string;
  dataType: CategoryAttributeDataType;
  options: string[];
  sampleValue?: string | null;
  isFilterable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryProductsParams {
  brandName?: string;
  minPrice?: number;
  maxPrice?: number;
  specs?: string[];
  sortBy?: "newest" | "price_asc" | "price_desc" | "best_selling";
  page?: number;
  size?: number;
}
