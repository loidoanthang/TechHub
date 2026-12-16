import {
  HeroBento,
  CategoryGrid,
  TopSellingProducts,
  NewestProducts,
} from "@/features/home/components";

export default function HomePage() {
  return (
    <div className="w-full flex flex-col">
      <HeroBento />
      <CategoryGrid />
      <TopSellingProducts />
      <NewestProducts />
    </div>
  );
}
