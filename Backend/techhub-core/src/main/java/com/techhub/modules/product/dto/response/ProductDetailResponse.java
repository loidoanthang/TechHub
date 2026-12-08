package com.techhub.modules.product.dto.response;

import com.techhub.modules.product.enums.ProductApprovalStatus;
import com.techhub.modules.product.enums.ProductVisibilityStatus;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record ProductDetailResponse(
        UUID id,
        UUID shopId,
        String sellerName,
        UUID categoryId,
        String categoryName,
        String brandName,
        String name,
        String slug,
        String description,
        Map<String, Object> attributes,
        ProductApprovalStatus approvalStatus,
        ProductVisibilityStatus visibilityStatus,
        boolean isSuspended,
        boolean isDeleted,
        List<ProductImageResponse> images,
        List<ProductVariantResponse> variants,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        List<StaleAttributeWarning> staleAttributes,
        long soldCount,
        String suspensionReason
) {
    public ProductDetailResponse(
            UUID id, UUID shopId, String sellerName, UUID categoryId, String categoryName,
            String brandName, String name, String slug, String description, Map<String, Object> attributes,
            ProductApprovalStatus approvalStatus, ProductVisibilityStatus visibilityStatus,
            boolean isSuspended, boolean isDeleted, List<ProductImageResponse> images,
            List<ProductVariantResponse> variants, LocalDateTime createdAt, LocalDateTime updatedAt,
            List<StaleAttributeWarning> staleAttributes, long soldCount
    ) {
        this(id, shopId, sellerName, categoryId, categoryName, brandName, name, slug, description,
                attributes, approvalStatus, visibilityStatus, isSuspended, isDeleted,
                images, variants, createdAt, updatedAt, staleAttributes, soldCount, null);
    }

    public ProductDetailResponse(
            UUID id, UUID shopId, String sellerName, UUID categoryId, String categoryName,
            String brandName, String name, String slug, String description, Map<String, Object> attributes,
            ProductApprovalStatus approvalStatus, ProductVisibilityStatus visibilityStatus,
            boolean isSuspended, boolean isDeleted, List<ProductImageResponse> images,
            List<ProductVariantResponse> variants, LocalDateTime createdAt, LocalDateTime updatedAt,
            List<StaleAttributeWarning> staleAttributes
    ) {
        this(id, shopId, sellerName, categoryId, categoryName, brandName, name, slug, description,
                attributes, approvalStatus, visibilityStatus, isSuspended, isDeleted,
                images, variants, createdAt, updatedAt, staleAttributes, 0L, null);
    }

    public ProductDetailResponse(
            UUID id,
            UUID shopId,
            String sellerName,
            UUID categoryId,
            String categoryName,
            String brandName,
            String name,
            String slug,
            String description,
            Map<String, Object> attributes,
            ProductApprovalStatus approvalStatus,
            ProductVisibilityStatus visibilityStatus,
            boolean isSuspended,
            boolean isDeleted,
            List<ProductImageResponse> images,
            List<ProductVariantResponse> variants,
            LocalDateTime createdAt,
            LocalDateTime updatedAt
    ) {
        this(id, shopId, sellerName, categoryId, categoryName, brandName, name, slug, description,
                attributes, approvalStatus, visibilityStatus, isSuspended, isDeleted,
                images, variants, createdAt, updatedAt, Collections.emptyList(), 0L, null);
    }

    public ProductDetailResponse(
            UUID id,
            UUID shopId,
            UUID categoryId,
            String categoryName,
            String brandName,
            String name,
            String slug,
            String description,
            Map<String, Object> attributes,
            ProductApprovalStatus approvalStatus,
            ProductVisibilityStatus visibilityStatus,
            boolean isSuspended,
            boolean isDeleted,
            List<ProductImageResponse> images,
            List<ProductVariantResponse> variants,
            LocalDateTime createdAt,
            LocalDateTime updatedAt
    ) {
        this(id, shopId, null, categoryId, categoryName, brandName, name, slug, description,
                attributes, approvalStatus, visibilityStatus, isSuspended, isDeleted,
                images, variants, createdAt, updatedAt, Collections.emptyList(), 0L, null);
    }
}
