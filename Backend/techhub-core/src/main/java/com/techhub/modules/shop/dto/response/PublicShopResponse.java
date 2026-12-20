package com.techhub.modules.shop.dto.response;

import com.techhub.modules.shop.enums.ShopStatus;

import java.time.LocalDateTime;
import java.util.UUID;

public record PublicShopResponse(
        UUID id,
        String sellerName,
        String name,
        String description,
        String avatarUrl,
        String bannerUrl,
        ShopStatus status,
        String warehouseProvince,
        String warehouseDistrict,
        LocalDateTime createdAt,
        UUID sellerUserId,
        long followerCount,
        long productCount
) {
    public PublicShopResponse(
            UUID id,
            String sellerName,
            String name,
            String description,
            String avatarUrl,
            String bannerUrl,
            ShopStatus status,
            String warehouseProvince,
            String warehouseDistrict,
            LocalDateTime createdAt
    ) {
        this(id, sellerName, name, description, avatarUrl, bannerUrl, status,
                warehouseProvince, warehouseDistrict, createdAt, null, 0L, 0L);
    }

    public PublicShopResponse(
            UUID id,
            String sellerName,
            String name,
            String description,
            String avatarUrl,
            String bannerUrl,
            ShopStatus status,
            String warehouseProvince,
            String warehouseDistrict,
            LocalDateTime createdAt,
            UUID sellerUserId
    ) {
        this(id, sellerName, name, description, avatarUrl, bannerUrl, status,
                warehouseProvince, warehouseDistrict, createdAt, sellerUserId, 0L, 0L);
    }
}
