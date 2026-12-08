package com.techhub.modules.product.dto.response;

import com.techhub.modules.product.enums.ProductApprovalStatus;
import com.techhub.modules.product.enums.ProductVisibilityStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

public record AdminProductSummaryResponse(
        UUID id,
        UUID shopId,
        String shopName,
        String sellerName,
        String name,
        String slug,
        String brandName,
        UUID categoryId,
        String categoryName,
        String coverImageUrl,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        long totalStock,
        long variantsCount,
        ProductApprovalStatus approvalStatus,
        ProductVisibilityStatus visibilityStatus,
        boolean isSuspended,
        boolean isDeleted,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        long soldCount
) {
    public AdminProductSummaryResponse(
            UUID id, UUID shopId, String shopName, String sellerName, String name, String slug,
            String brandName, UUID categoryId, String categoryName, String coverImageUrl,
            BigDecimal minPrice, BigDecimal maxPrice, long totalStock, long variantsCount,
            ProductApprovalStatus approvalStatus, ProductVisibilityStatus visibilityStatus,
            boolean isSuspended, boolean isDeleted, LocalDateTime createdAt, LocalDateTime updatedAt
    ) {
        this(id, shopId, shopName, sellerName, name, slug, brandName, categoryId, categoryName,
                coverImageUrl, minPrice, maxPrice, totalStock, variantsCount, approvalStatus,
                visibilityStatus, isSuspended, isDeleted, createdAt, updatedAt, 0L);
    }
}
