package com.techhub.modules.product.dto.response;

import com.techhub.modules.category.enums.CategoryStatus;
import com.techhub.modules.product.enums.ProductApprovalStatus;
import com.techhub.modules.product.enums.ProductVisibilityStatus;
import com.techhub.modules.shop.enums.ShopStatus;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record AdminProductDetailResponse(
        UUID id,
        UUID shopId,
        String shopName,
        String sellerName,
        ShopStatus shopStatus,
        UUID categoryId,
        String categoryName,
        CategoryStatus categoryStatus,
        String brandName,
        String name,
        String slug,
        String description,
        Map<String, Object> attributes,
        ProductApprovalStatus approvalStatus,
        ProductVisibilityStatus visibilityStatus,
        String rejectionReason,
        boolean isSuspended,
        String suspensionReason,
        boolean isDeleted,
        List<ProductImageResponse> images,
        List<ProductVariantResponse> variants,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        long soldCount
) {
    public AdminProductDetailResponse(
            UUID id, UUID shopId, String shopName, String sellerName, ShopStatus shopStatus,
            UUID categoryId, String categoryName, CategoryStatus categoryStatus,
            String brandName, String name, String slug, String description,
            Map<String, Object> attributes, ProductApprovalStatus approvalStatus,
            ProductVisibilityStatus visibilityStatus, String rejectionReason,
            boolean isSuspended, boolean isDeleted,
            List<ProductImageResponse> images, List<ProductVariantResponse> variants,
            LocalDateTime createdAt, LocalDateTime updatedAt, long soldCount
    ) {
        this(id, shopId, shopName, sellerName, shopStatus, categoryId, categoryName, categoryStatus,
                brandName, name, slug, description, attributes, approvalStatus, visibilityStatus,
                rejectionReason, isSuspended, null, isDeleted, images, variants, createdAt, updatedAt, soldCount);
    }

    public AdminProductDetailResponse(
            UUID id, UUID shopId, String shopName, String sellerName, ShopStatus shopStatus,
            UUID categoryId, String categoryName, CategoryStatus categoryStatus,
            String brandName, String name, String slug, String description,
            Map<String, Object> attributes, ProductApprovalStatus approvalStatus,
            ProductVisibilityStatus visibilityStatus, String rejectionReason,
            boolean isSuspended, boolean isDeleted,
            List<ProductImageResponse> images, List<ProductVariantResponse> variants,
            LocalDateTime createdAt, LocalDateTime updatedAt
    ) {
        this(id, shopId, shopName, sellerName, shopStatus, categoryId, categoryName, categoryStatus,
                brandName, name, slug, description, attributes, approvalStatus, visibilityStatus,
                rejectionReason, isSuspended, null, isDeleted, images, variants, createdAt, updatedAt, 0L);
    }

    public AdminProductDetailResponse(
            UUID id, UUID shopId, String shopName, String sellerName, ShopStatus shopStatus,
            UUID categoryId, String categoryName, CategoryStatus categoryStatus,
            String brandName, String name, String slug, String description,
            Map<String, Object> attributes, ProductApprovalStatus approvalStatus,
            ProductVisibilityStatus visibilityStatus, boolean isSuspended, boolean isDeleted,
            List<ProductImageResponse> images, List<ProductVariantResponse> variants,
            LocalDateTime createdAt, LocalDateTime updatedAt
    ) {
        this(id, shopId, shopName, sellerName, shopStatus, categoryId, categoryName, categoryStatus,
                brandName, name, slug, description, attributes, approvalStatus, visibilityStatus,
                null, isSuspended, null, isDeleted, images, variants, createdAt, updatedAt, 0L);
    }
}
