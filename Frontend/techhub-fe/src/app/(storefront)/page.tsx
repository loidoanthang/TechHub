import {
  HeroBento,
  CategoryGrid,
  FlashDeals,
  TopSellingProducts,
  RecommendedProducts,
} from "@/features/home/components";

export default function HomePage() {
  return (
    <div className="w-full flex flex-col">
      <HeroBento />
      <CategoryGrid />
      {/* <FlashDeals /> */}
      <TopSellingProducts />
      <RecommendedProducts />
    </div>
  );
}
