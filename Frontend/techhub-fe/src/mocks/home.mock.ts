export interface FlashDealItem {
  id: string;
  title: string;
  price: number;
  originalPrice: number;
  discountPercentage: number;
  vendorName: string;
  isVerifiedVendor: boolean;
  imageUrl: string;
  rating: number;
  reviewsCount: number;
  soldCount: number;
  totalStock: number;
}

export const MOCK_FLASH_DEALS: FlashDealItem[] = [
  {
    id: "deal-1",
    title: "Laptop Gaming ROG Zephyrus G16 OLED (Core Ultra 9, RTX 4070)",
    price: 46990000,
    originalPrice: 56990000,
    discountPercentage: 18,
    vendorName: "ASUS Republic Store",
    isVerifiedVendor: true,
    imageUrl: "https://images.unsplash.com/photo-1593642632823-8f785ba67e45?q=80&w=600&auto=format&fit=crop",
    rating: 4.9,
    reviewsCount: 38,
    soldCount: 42,
    totalStock: 50,
  },
  {
    id: "deal-2",
    title: "Bàn phím cơ Custom Keychron Q3 Pro SE Wireless",
    price: 4490000,
    originalPrice: 5290000,
    discountPercentage: 15,
    vendorName: "Keychron Official",
    isVerifiedVendor: true,
    imageUrl: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?q=80&w=600&auto=format&fit=crop",
    rating: 4.8,
    reviewsCount: 112,
    soldCount: 78,
    totalStock: 100,
  },
  {
    id: "deal-3",
    title: "Tai nghe chống ồn Sony WH-1000XM5 Wireless",
    price: 7890000,
    originalPrice: 9490000,
    discountPercentage: 17,
    vendorName: "Sony Direct",
    isVerifiedVendor: true,
    imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?q=80&w=600&auto=format&fit=crop",
    rating: 4.9,
    reviewsCount: 204,
    soldCount: 91,
    totalStock: 100,
  },
];
