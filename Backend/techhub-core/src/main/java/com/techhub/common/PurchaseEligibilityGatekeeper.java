package com.techhub.common;

import com.techhub.exception.BusinessException;
import com.techhub.exception.ErrorCode;
import com.techhub.modules.category.entity.Category;
import com.techhub.modules.category.enums.CategoryStatus;
import com.techhub.modules.product.entity.Product;
import com.techhub.modules.product.entity.ProductVariant;
import com.techhub.modules.product.enums.ProductApprovalStatus;
import com.techhub.modules.product.enums.ProductVariantStatus;
import com.techhub.modules.product.enums.ProductVisibilityStatus;
import com.techhub.modules.seller.entity.Seller;
import com.techhub.modules.shop.entity.Shop;
import com.techhub.modules.shop.enums.ShopStatus;
import com.techhub.modules.user.entity.User;
import com.techhub.modules.user.enums.UserStatus;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

/**
 * Centralized 5-tier purchase eligibility gatekeeper (Root -> Leaf):
 * Shop/Seller & Anti-Self-Buying -> Category -> Product -> ProductVariant & Price.
 * Does NOT check cart capacity, order quantity, or DB-locked stock.
 */
@Slf4j
@Component
public class PurchaseEligibilityGatekeeper {

    public Optional<ErrorCode> evaluate(UUID buyerUserId, Product product, ProductVariant variant) {
        if (product == null) {
            return Optional.of(ErrorCode.PRODUCT_NOT_FOUND);
        }

        // 1. Shop, Seller & Anti-Self-Buying (Root)
        Shop shop = product.getShop();
        if (shop == null) {
            return Optional.of(ErrorCode.SHOP_NOT_FOUND);
        }

        Seller seller = shop.getSeller();
        User sellerUser = (seller != null) ? seller.getUser() : null;
        if (sellerUser != null) {
            if (buyerUserId != null && buyerUserId.equals(sellerUser.getId())) {
                log.warn("Buyer {} attempted to purchase own product from shop {}", buyerUserId, shop.getId());
                return Optional.of(ErrorCode.CANNOT_ADD_OWN_PRODUCT);
            }
            if (sellerUser.getStatus() != UserStatus.ACTIVE) {
                return Optional.of(ErrorCode.SHOP_NOT_ACTIVE);
            }
        }

        if (shop.getStatus() == ShopStatus.PAUSED) {
            return Optional.of(ErrorCode.SHOP_IS_PAUSED);
        }

        if (shop.getStatus() != ShopStatus.ACTIVE) {
            return Optional.of(ErrorCode.SHOP_NOT_ACTIVE);
        }

        // 2. Category
        Category category = product.getCategory();
        if (category != null && (category.isDeleted() || category.getStatus() != CategoryStatus.ACTIVE)) {
            return Optional.of(ErrorCode.CATEGORY_INACTIVE);
        }

        // 3. Product
        if (product.isDeleted() || product.getVisibilityStatus() != ProductVisibilityStatus.PUBLISHED) {
            return Optional.of(ErrorCode.PRODUCT_NOT_FOUND);
        }

        if (product.getApprovalStatus() != ProductApprovalStatus.APPROVED) {
            return Optional.of(ErrorCode.PRODUCT_NOT_APPROVED);
        }

        if (product.isSuspended()) {
            return Optional.of(ErrorCode.PRODUCT_SUSPENDED);
        }

        // 4. ProductVariant & Price (Leaf)
        if (variant == null || variant.isDeleted() || variant.getStatus() != ProductVariantStatus.ACTIVE) {
            return Optional.of(ErrorCode.VARIANT_NOT_FOUND);
        }

        if (variant.getPrice() == null || variant.getPrice().compareTo(BigDecimal.ZERO) <= 0) {
            return Optional.of(ErrorCode.INVALID_PRICE_RANGE);
        }

        return Optional.empty();
    }

    public void validateOrThrow(UUID buyerUserId, Product product, ProductVariant variant) {
        evaluate(buyerUserId, product, variant).ifPresent(errorCode -> {
            throw new BusinessException(errorCode);
        });
    }
}
