import { Suspense } from "react";
import { CategoryDiscoveryView } from "@/features/categories/components/CategoryDiscoveryView";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

async function CategoryPageContent({ params }: CategoryPageProps) {
  const { slug } = await params;
  return <CategoryDiscoveryView slug={slug} />;
}

export default function CategoryPage({ params }: CategoryPageProps) {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-sm text-slate-500">
          Đang tải danh mục...
        </div>
      }
    >
      <CategoryPageContent params={params} />
    </Suspense>
  );
}
