package com.techhub.modules.cart.service.impl;

import com.techhub.exception.BusinessException;
import com.techhub.exception.ErrorCode;
import com.techhub.modules.cart.dto.response.CartCountResponse;
import com.techhub.modules.cart.dto.response.CartItemResponse;
import com.techhub.modules.cart.dto.response.CartResponse;
import com.techhub.modules.cart.dto.response.RecentCartItemResponse;
import com.techhub.modules.cart.dto.response.RecentCartResponse;
import com.techhub.modules.cart.dto.response.ShopCartGroupResponse;
import org.springframework.data.domain.PageRequest;
import com.techhub.modules.cart.dto.request.AddToCartRequest;
import com.techhub.modules.cart.dto.request.CartPreviewRequest;
import com.techhub.modules.cart.dto.request.DeleteCartItemsRequest;
import com.techhub.modules.cart.dto.request.UpdateCartItemRequest;
import com.techhub.modules.cart.service.CartService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;
import com.techhub.modules.cart.dto.response.AppliedVoucherPreviewResponse;
import com.techhub.modules.cart.dto.response.CartItemPreviewResponse;
import com.techhub.modules.cart.dto.response.CartPreviewResponse;
import com.techhub.modules.cart.dto.response.ShopCartPreviewGroupResponse;
import com.techhub.modules.category.enums.CategoryStatus;
import com.techhub.modules.product.enums.ProductApprovalStatus;
import com.techhub.modules.product.enums.ProductVariantStatus;
import com.techhub.modules.product.enums.ProductVisibilityStatus;
import com.techhub.modules.shop.enums.ShopStatus;
import com.techhub.modules.user.enums.UserStatus;
import com.techhub.modules.voucher.enums.DiscountType;
import com.techhub.modules.voucher.enums.VoucherAppliesTo;
import com.techhub.modules.voucher.enums.VoucherType;
import com.techhub.modules.cart.entity.Cart;
import com.techhub.modules.cart.entity.CartItem;
import com.techhub.modules.cart.repository.CartItemRepository;
import com.techhub.modules.cart.repository.CartRepository;
import com.techhub.modules.category.entity.Category;
import com.techhub.modules.product.entity.Product;
import com.techhub.modules.product.entity.ProductImage;
import com.techhub.modules.product.entity.ProductVariant;
import com.techhub.modules.product.repository.ProductImageRepository;
import com.techhub.modules.product.repository.ProductVariantRepository;
import com.techhub.modules.seller.entity.Seller;
import com.techhub.modules.shipping.entity.ShippingOption;
import com.techhub.modules.shipping.repository.ShippingOptionRepository;
import com.techhub.modules.shop.entity.Shop;
import com.techhub.modules.user.entity.User;
import com.techhub.modules.user.repository.UserRepository;
import com.techhub.modules.voucher.entity.Voucher;
import com.techhub.modules.voucher.repository.VoucherRepository;
import com.techhub.modules.cart.service.CartService;
import com.techhub.modules.cart.service.OrderPricingEngine;
import com.techhub.modules.cart.service.PricingCalculationResult;

@Service
@RequiredArgsConstructor
@Slf4j
public class CartServiceImpl implements CartService {

    private final CartRepository cartRepository;
    private final CartItemRepository cartItemRepository;
    private final UserRepository userRepository;
    private final ProductImageRepository productImageRepository;
    private final ProductVariantRepository productVariantRepository;
    private final OrderPricingEngine orderPricingEngine;

    private static final UUID UNKNOWN_SHOP_ID = new UUID(0L, 0L);
    private static final int MAX_RECENT_CART_ITEMS = 5;

    @Override
    @Transactional
    public CartResponse getCartDetails(UUID userId) {
        log.info("Fetching cart details for user: {}", userId);

        // 1. Get or create Cart (Lazy Initialization - BR-12)
        Cart cart = cartRepository.findByUserId(userId)
                .orElseGet(() -> {
                    log.info("Lazy initializing new cart for user: {}", userId);
                    User user = userRepository.findById(userId)
                            .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));
                    Cart newCart = Cart.builder()
                            .user(user)
                            .build();
                    return cartRepository.save(newCart);
                });

        // 2. Fetch all cart items with deep relations in 1 single query via @EntityGraph
        List<CartItem> items = cartItemRepository.findByCartIdWithDetails(cart.getId());
        if (items.isEmpty()) {
            log.info("Cart is empty for user: {}", userId);
            return new CartResponse(cart.getId(), 0, 0, Collections.emptyList());
        }

        // 3. Batch fetch fallback cover images for variants lacking own imageUrl
        Set<UUID> missingImageProductIds = items.stream()
                .filter(item -> item.getProduct() != null && item.getProductVariant() != null &&
                        (item.getProductVariant().getImageUrl() == null || item.getProductVariant().getImageUrl().isBlank()))
                .map(item -> item.getProduct().getId())
                .collect(Collectors.toSet());

        Map<UUID, String> fallbackCoverMap = new HashMap<>();
        if (!missingImageProductIds.isEmpty()) {
            List<ProductImage> coverImages = productImageRepository.findByProductIdInAndDisplayOrder(missingImageProductIds, 0);
            for (ProductImage pi : coverImages) {
                fallbackCoverMap.put(pi.getProduct().getId(), pi.getImageUrl());
            }
        }

        // 4. Map each CartItem and evaluate Live Price, Stock & 5-Tier Gatekeeper status
        Map<UUID, List<CartItemResponse>> shopItemsMap = new LinkedHashMap<>();
        Map<UUID, Shop> shopEntityMap = new LinkedHashMap<>();

        for (CartItem item : items) {
            Product product = item.getProduct();
            ProductVariant variant = item.getProductVariant();
            Shop shop = (product != null) ? product.getShop() : null;
            Seller seller = (shop != null) ? shop.getSeller() : null;
            User sellerUser = (seller != null) ? seller.getUser() : null;
            Category category = (product != null) ? product.getCategory() : null;

            // Monetary calculations (Scale 2, HALF_UP)
            BigDecimal price = (variant != null && variant.getPrice() != null)
                    ? variant.getPrice().setScale(2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

            int quantity = item.getQuantity();
            BigDecimal itemSubtotal = price.multiply(BigDecimal.valueOf(quantity)).setScale(2, RoundingMode.HALF_UP);

            int stock = (variant != null) ? variant.getStockQuantity() : 0;
            boolean isOutOfStock = (stock == 0);

            // Gatekeeper 5-Tier & Live Stock Evaluation
            boolean isAvailable = true;
            String unavailableReason = null;

            if (variant == null || variant.isDeleted() || variant.getStatus() == ProductVariantStatus.INACTIVE) {
                isAvailable = false;
                unavailableReason = "VARIANT_UNAVAILABLE";
            } else if (product == null || product.isDeleted() || product.isSuspended()
                    || product.getVisibilityStatus() != ProductVisibilityStatus.PUBLISHED
                    || product.getApprovalStatus() != ProductApprovalStatus.APPROVED) {
                isAvailable = false;
                unavailableReason = "PRODUCT_UNAVAILABLE";
            } else if (category == null || category.getStatus() == CategoryStatus.INACTIVE) {
                isAvailable = false;
                unavailableReason = "CATEGORY_INACTIVE";
            } else if (shop == null || shop.getStatus() == ShopStatus.BANNED || shop.getStatus() == ShopStatus.SUSPENDED
                    || (sellerUser != null && (sellerUser.getStatus() == UserStatus.BANNED || sellerUser.getStatus() == UserStatus.DELETED))) {
                isAvailable = false;
                unavailableReason = "SHOP_NOT_ACTIVE";
            } else if (shop.getStatus() == ShopStatus.PAUSED) {
                isAvailable = false;
                unavailableReason = "SHOP_IS_PAUSED";
            } else if (price.compareTo(BigDecimal.ZERO) <= 0) {
                isAvailable = false;
                unavailableReason = "INVALID_PRICE";
            } else if (stock == 0) {
                isAvailable = false;
                unavailableReason = "OUT_OF_STOCK";
            } else if (quantity > stock) {
                isAvailable = false;
                unavailableReason = "EXCEEDS_AVAILABLE_STOCK";
            }

            // Image URL resolution: Prefer variant imageUrl, fallback to product cover image
            String imageUrl = (variant != null && variant.getImageUrl() != null && !variant.getImageUrl().isBlank())
                    ? variant.getImageUrl()
                    : ((product != null) ? fallbackCoverMap.get(product.getId()) : null);

            CartItemResponse itemResponse = new CartItemResponse(
                    item.getId(),
                    (product != null) ? product.getId() : null,
                    (product != null) ? product.getName() : "Unknown Product",
                    (product != null) ? product.getSlug() : null,
                    (variant != null) ? variant.getId() : null,
                    (variant != null) ? variant.getSku() : null,
                    (variant != null) ? variant.getVariantName() : null,
                    (variant != null) ? variant.getAttributes() : null,
                    price,
                    quantity,
                    itemSubtotal,
                    imageUrl,
                    stock,
                    isOutOfStock,
                    isAvailable,
                    unavailableReason,
                    item.getCreatedAt()
            );

            UUID shopId = (shop != null) ? shop.getId() : UNKNOWN_SHOP_ID;
            shopItemsMap.computeIfAbsent(shopId, k -> new ArrayList<>()).add(itemResponse);
            if (shop != null) {
                shopEntityMap.putIfAbsent(shopId, shop);
            }
        }

        // 5. In-Memory Grouping by Shop (BR-13)
        List<ShopCartGroupResponse> shopGroups = new ArrayList<>();
        for (Map.Entry<UUID, List<CartItemResponse>> entry : shopItemsMap.entrySet()) {
            UUID shopId = entry.getKey();
            Shop shop = shopEntityMap.get(shopId);
            boolean isShopPaused = (shop != null && shop.getStatus() == ShopStatus.PAUSED);
            String shopName = (shop != null) ? shop.getName() : "Unknown Shop";
            String sellerName = (shop != null && shop.getSeller() != null) ? shop.getSeller().getSellerName() : null;
            ShopStatus shopStatus = (shop != null) ? shop.getStatus() : ShopStatus.SUSPENDED;

            shopGroups.add(new ShopCartGroupResponse(
                    shopId,
                    shopName,
                    sellerName,
                    shopStatus,
                    isShopPaused,
                    entry.getValue()
            ));
        }

        // 6. Aggregate Overall Cart Metrics
        int totalItemTypes = items.size();
        int totalQuantity = items.stream().mapToInt(CartItem::getQuantity).sum();

        log.info("Cart details retrieved successfully for user: {} (totalItemTypes: {}, totalQuantity: {})",
                userId, totalItemTypes, totalQuantity);

        return new CartResponse(cart.getId(), totalItemTypes, totalQuantity, shopGroups);
    }

    @Override
    @Transactional(readOnly = true)
    public CartCountResponse getCartCount(UUID userId) {
        log.debug("Fetching cart count for user: {}", userId);

        if (userId == null) {
            return CartCountResponse.empty();
        }

        int totalItemTypes = cartItemRepository.countByUserId(userId);
        log.debug("Cart count retrieved successfully for user: {} (totalItemTypes: {})", userId, totalItemTypes);
        return new CartCountResponse(totalItemTypes);
    }

    @Override
    @Transactional(readOnly = true)
    public RecentCartResponse getRecentCartItems(UUID userId) {
        log.debug("Fetching recent cart items for user: {}", userId);

        if (userId == null) {
            return RecentCartResponse.empty();
        }

        int totalItemTypes = cartItemRepository.countByUserId(userId);
        if (totalItemTypes == 0) {
            return RecentCartResponse.empty();
        }

        List<CartItem> recentItems = cartItemRepository.findRecentByUserId(userId, PageRequest.of(0, MAX_RECENT_CART_ITEMS));
        if (recentItems.isEmpty()) {
            return new RecentCartResponse(totalItemTypes, totalItemTypes, Collections.emptyList());
        }

        Set<UUID> missingImageProductIds = recentItems.stream()
                .filter(item -> item.getProduct() != null && item.getProductVariant() != null &&
                        (item.getProductVariant().getImageUrl() == null || item.getProductVariant().getImageUrl().isBlank()))
                .map(item -> item.getProduct().getId())
                .collect(Collectors.toSet());

        Map<UUID, String> fallbackCoverMap = new HashMap<>();
        if (!missingImageProductIds.isEmpty()) {
            List<ProductImage> coverImages = productImageRepository.findByProductIdInAndDisplayOrder(missingImageProductIds, 0);
            for (ProductImage pi : coverImages) {
                fallbackCoverMap.put(pi.getProduct().getId(), pi.getImageUrl());
            }
        }

        List<RecentCartItemResponse> itemResponses = new ArrayList<>(recentItems.size());
        for (CartItem item : recentItems) {
            Product product = item.getProduct();
            ProductVariant variant = item.getProductVariant();

            BigDecimal price = (variant != null && variant.getPrice() != null)
                    ? variant.getPrice().setScale(2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

            String imageUrl = (variant != null && variant.getImageUrl() != null && !variant.getImageUrl().isBlank())
                    ? variant.getImageUrl()
                    : ((product != null) ? fallbackCoverMap.get(product.getId()) : null);

            itemResponses.add(new RecentCartItemResponse(
                    item.getId(),
                    (product != null) ? product.getId() : null,
                    (product != null) ? product.getName() : "Unknown Product",
                    (product != null) ? product.getSlug() : null,
                    (variant != null) ? variant.getId() : null,
                    (variant != null) ? variant.getVariantName() : null,
                    price,
                    item.getQuantity(),
                    imageUrl
            ));
        }

        int remainingCount = Math.max(0, totalItemTypes - itemResponses.size());
        return new RecentCartResponse(totalItemTypes, remainingCount, itemResponses);
    }

    @Override
    @Transactional
    public CartItemResponse addToCart(UUID userId, AddToCartRequest request) {
        log.info("Processing add to cart for user: {}, variant: {}, quantity: {}",
                userId, request.productVariantId(), request.quantity());

        // 1. Get or create Cart with Pessimistic Lock to serialize concurrent requests per user (BR-12)
        Cart cart = cartRepository.findByUserIdWithLock(userId)
                .orElseGet(() -> {
                    log.info("Lazy initializing new cart for user: {}", userId);
                    User user = userRepository.findById(userId)
                            .orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));
                    Cart newCart = Cart.builder()
                            .user(user)
                            .build();
                    try {
                        return cartRepository.save(newCart);
                    } catch (DataIntegrityViolationException ex) {
                        return cartRepository.findByUserIdWithLock(userId)
                                .orElseThrow(() -> ex);
                    }
                });

        // 2. Fetch Variant with ancestor details in 1 single query via @EntityGraph
        ProductVariant variant = productVariantRepository.findByIdWithDetails(request.productVariantId())
                .orElseThrow(() -> new BusinessException(ErrorCode.VARIANT_NOT_FOUND));

        // 3. Gatekeeper 5-Tier Checks & Anti-Self-Buying (BR-11A, BR-11B, BR-07)
        if (variant.getStatus() != ProductVariantStatus.ACTIVE) {
            log.warn("Cannot add inactive variant {} to cart", variant.getId());
            throw new BusinessException(ErrorCode.VARIANT_NOT_FOUND);
        }

        Product product = variant.getProduct();
        if (product == null || product.isDeleted() || product.getVisibilityStatus() != ProductVisibilityStatus.PUBLISHED) {
            log.warn("Cannot add deleted or unlisted product to cart: {}", product != null ? product.getId() : null);
            throw new BusinessException(ErrorCode.PRODUCT_NOT_FOUND);
        }

        if (product.getApprovalStatus() != ProductApprovalStatus.APPROVED) {
            log.warn("Cannot add unapproved product to cart: {}", product.getId());
            throw new BusinessException(ErrorCode.PRODUCT_NOT_APPROVED);
        }

        if (product.isSuspended()) {
            log.warn("Cannot add suspended product to cart: {}", product.getId());
            throw new BusinessException(ErrorCode.PRODUCT_SUSPENDED);
        }

        Shop shop = product.getShop();
        if (shop == null) {
            throw new BusinessException(ErrorCode.SHOP_NOT_FOUND);
        }

        Seller seller = shop.getSeller();
        if (seller == null || seller.getUser() == null) {
            throw new BusinessException(ErrorCode.SELLER_NOT_FOUND);
        }

        // Anti-Self-Buying: Shop owner cannot add their own products (BR-11B)
        if (userId.equals(seller.getUser().getId())) {
            log.warn("User {} attempted to add product {} from their own shop {}", userId, product.getId(), shop.getId());
            throw new BusinessException(ErrorCode.CANNOT_ADD_OWN_PRODUCT);
        }

        // Shop status checks (BR-07)
        if (shop.getStatus() == ShopStatus.PAUSED) {
            log.warn("Cannot add product from paused shop: {}", shop.getId());
            throw new BusinessException(ErrorCode.SHOP_IS_PAUSED);
        }

        if (shop.getStatus() != ShopStatus.ACTIVE || seller.getUser().getStatus() != UserStatus.ACTIVE) {
            log.warn("Cannot add product from inactive shop {} or banned seller {}", shop.getId(), seller.getUser().getId());
            throw new BusinessException(ErrorCode.SHOP_NOT_ACTIVE);
        }

        // Category status check (BR-11A)
        Category category = product.getCategory();
        if (category == null || category.getStatus() != CategoryStatus.ACTIVE) {
            log.warn("Cannot add product from inactive category: {}", category != null ? category.getId() : null);
            throw new BusinessException(ErrorCode.CATEGORY_INACTIVE);
        }

        // 4. Existing Item Check & Cart Capacity Check (BR-11B & BR-12)
        Optional<CartItem> existingItemOpt = cartItemRepository.findByCartIdAndProductVariantId(cart.getId(), variant.getId());
        CartItem itemToSave;
        int targetQuantity;

        if (existingItemOpt.isPresent()) {
            CartItem existingItem = existingItemOpt.get();
            targetQuantity = existingItem.getQuantity() + request.quantity();
            if (targetQuantity > 999) {
                log.warn("Accumulated quantity {} exceeds maximum limit 999", targetQuantity);
                throw new BusinessException(ErrorCode.INVALID_QUANTITY);
            }
            if (targetQuantity > variant.getStockQuantity()) {
                log.warn("Accumulated quantity {} exceeds available stock {}", targetQuantity, variant.getStockQuantity());
                throw new BusinessException(ErrorCode.INSUFFICIENT_STOCK);
            }
            existingItem.setQuantity(targetQuantity);
            itemToSave = existingItem;
        } else {
            // New SKU: Check Cart capacity (max 50 distinct items)
            int currentItemTypesCount = cartItemRepository.countByCartId(cart.getId());
            if (currentItemTypesCount >= 50) {
                log.warn("Cart {} capacity reached limit (50 items)", cart.getId());
                throw new BusinessException(ErrorCode.CART_LIMIT_EXCEEDED);
            }
            targetQuantity = request.quantity();
            if (targetQuantity > variant.getStockQuantity()) {
                log.warn("Requested quantity {} exceeds available stock {}", targetQuantity, variant.getStockQuantity());
                throw new BusinessException(ErrorCode.INSUFFICIENT_STOCK);
            }
            itemToSave = CartItem.builder()
                    .cart(cart)
                    .product(product)
                    .productVariant(variant)
                    .quantity(targetQuantity)
                    .build();
        }

        // 5. Persist with Double-Click Race Condition Handling
        try {
            itemToSave = cartItemRepository.saveAndFlush(itemToSave);
        } catch (DataIntegrityViolationException ex) {
            log.warn("Concurrent duplicate insert detected for cart {} and variant {}. Merging quantities.",
                    cart.getId(), variant.getId());
            CartItem reloadedItem = cartItemRepository.findByCartIdAndProductVariantId(cart.getId(), variant.getId())
                    .orElseThrow(() -> ex);
            int mergedQty = reloadedItem.getQuantity() + request.quantity();
            if (mergedQty > 999) {
                throw new BusinessException(ErrorCode.INVALID_QUANTITY);
            }
            if (mergedQty > variant.getStockQuantity()) {
                throw new BusinessException(ErrorCode.INSUFFICIENT_STOCK);
            }
            reloadedItem.setQuantity(mergedQty);
            itemToSave = cartItemRepository.saveAndFlush(reloadedItem);
        }

        // 6. Build and return CartItemResponse
        return buildCartItemResponse(itemToSave, product, variant);
    }

    @Override
    @Transactional
    public CartItemResponse updateCartItem(UUID userId, UUID itemId, UpdateCartItemRequest request) {
        log.info("Updating cart item quantity for user: {}, itemId: {}, newQuantity: {}",
                userId, itemId, request.quantity());

        // 1. Fetch CartItem with Pessimistic Lock & Full Graph (Zero IDOR + 1 Query)
        CartItem item = cartItemRepository.findByIdAndUserIdWithDetailsForUpdate(itemId, userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.CART_ITEM_NOT_FOUND));

        ProductVariant variant = item.getProductVariant();
        if (variant == null || variant.isDeleted() || variant.getStatus() != ProductVariantStatus.ACTIVE) {
            log.warn("Cannot update cart item with inactive/deleted variant: {}", variant != null ? variant.getId() : null);
            throw new BusinessException(ErrorCode.VARIANT_NOT_FOUND);
        }

        Product product = item.getProduct();
        if (product == null || product.isDeleted() || product.getVisibilityStatus() != ProductVisibilityStatus.PUBLISHED) {
            log.warn("Cannot update cart item with unlisted/deleted product: {}", product != null ? product.getId() : null);
            throw new BusinessException(ErrorCode.PRODUCT_NOT_FOUND);
        }

        if (product.getApprovalStatus() != ProductApprovalStatus.APPROVED) {
            log.warn("Cannot update cart item with unapproved product: {}", product.getId());
            throw new BusinessException(ErrorCode.PRODUCT_NOT_APPROVED);
        }

        if (product.isSuspended()) {
            log.warn("Cannot update cart item with suspended product: {}", product.getId());
            throw new BusinessException(ErrorCode.PRODUCT_SUSPENDED);
        }

        Shop shop = product.getShop();
        if (shop == null) {
            throw new BusinessException(ErrorCode.SHOP_NOT_FOUND);
        }

        Seller seller = shop.getSeller();
        if (seller == null || seller.getUser() == null) {
            throw new BusinessException(ErrorCode.SELLER_NOT_FOUND);
        }

        if (shop.getStatus() == ShopStatus.PAUSED) {
            log.warn("Cannot update cart item from paused shop: {}", shop.getId());
            throw new BusinessException(ErrorCode.SHOP_IS_PAUSED);
        }

        if (shop.getStatus() != ShopStatus.ACTIVE || seller.getUser().getStatus() != UserStatus.ACTIVE) {
            log.warn("Cannot update cart item from inactive shop: {}", shop.getId());
            throw new BusinessException(ErrorCode.SHOP_NOT_ACTIVE);
        }

        Category category = product.getCategory();
        if (category == null || category.getStatus() != CategoryStatus.ACTIVE) {
            log.warn("Cannot update cart item with inactive category: {}", category != null ? category.getId() : null);
            throw new BusinessException(ErrorCode.CATEGORY_INACTIVE);
        }

        // 2. Validate Live Stock (BR-11C)
        if (request.quantity() > variant.getStockQuantity()) {
            log.warn("Requested quantity {} exceeds available stock {}", request.quantity(), variant.getStockQuantity());
            throw new BusinessException(ErrorCode.INSUFFICIENT_STOCK);
        }

        // 3. Update quantity & persist
        item.setQuantity(request.quantity());
        CartItem savedItem = cartItemRepository.save(item);

        // 4. Build and return updated CartItemResponse (Synchronizing Live Price & Subtotal)
        return buildCartItemResponse(savedItem, product, variant);
    }

    @Override
    @Transactional
    public void deleteCartItem(UUID userId, UUID itemId) {
        log.info("Removing cart item {} for user {}", itemId, userId);

        CartItem item = cartItemRepository.findByIdAndUserId(itemId, userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.CART_ITEM_NOT_FOUND));

        cartItemRepository.delete(item);

        log.info("Successfully removed cart item {} for user {}", itemId, userId);
    }

    @Override
    @Transactional
    public void deleteCartItems(UUID userId, DeleteCartItemsRequest request) {
        log.info("Removing multiple cart items for user {}", userId);

        if (request == null || request.cartItemIds() == null || request.cartItemIds().isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_DATA);
        }

        List<UUID> uniqueItemIds = request.cartItemIds().stream()
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (uniqueItemIds.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_DATA);
        }
        if (uniqueItemIds.size() > 50) {
            throw new BusinessException(ErrorCode.CART_LIMIT_EXCEEDED);
        }

        Cart cart = cartRepository.findByUserId(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.CART_ITEM_NOT_FOUND));

        int deletedCount = cartItemRepository.deleteItemsByCartIdAndIdIn(cart.getId(), uniqueItemIds);
        if (deletedCount != uniqueItemIds.size()) {
            log.warn("Bulk delete cart items mismatch for user {}: requested {}, deleted {}",
                    userId, uniqueItemIds.size(), deletedCount);
            throw new BusinessException(ErrorCode.CART_ITEM_NOT_FOUND);
        }

        log.info("Successfully removed {} cart items for user {}", deletedCount, userId);
    }

    private CartItemResponse buildCartItemResponse(CartItem item, Product product, ProductVariant variant) {
        String resolvedImageUrl = (variant.getImageUrl() != null && !variant.getImageUrl().isBlank())
                ? variant.getImageUrl()
                : null;
        if (resolvedImageUrl == null && product != null) {
            List<ProductImage> coverImages = productImageRepository.findByProductIdInAndDisplayOrder(
                    Collections.singleton(product.getId()), 0);
            if (!coverImages.isEmpty()) {
                resolvedImageUrl = coverImages.get(0).getImageUrl();
            }
        }

        BigDecimal price = (variant.getPrice() != null)
                ? variant.getPrice().setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal itemSubtotal = price.multiply(BigDecimal.valueOf(item.getQuantity()))
                .setScale(2, RoundingMode.HALF_UP);

        return new CartItemResponse(
                item.getId(),
                product.getId(),
                product.getName(),
                product.getSlug(),
                variant.getId(),
                variant.getSku(),
                variant.getVariantName(),
                variant.getAttributes(),
                price,
                item.getQuantity(),
                itemSubtotal,
                resolvedImageUrl,
                variant.getStockQuantity(),
                variant.getStockQuantity() == 0,
                true,
                null,
                item.getCreatedAt()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public CartPreviewResponse previewCart(UUID userId, CartPreviewRequest request) {
        log.info("Processing cart preview for user: {}", userId);

        if (request == null || request.selectedCartItemIds() == null || request.selectedCartItemIds().isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_DATA);
        }

        List<UUID> uniqueItemIds = request.selectedCartItemIds().stream()
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (uniqueItemIds.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_DATA);
        }
        if (uniqueItemIds.size() > 50) {
            throw new BusinessException(ErrorCode.CART_LIMIT_EXCEEDED);
        }

        // 1. Fetch CartItems with deep details via @EntityGraph (Zero N+1 Query)
        List<CartItem> items = cartItemRepository.findByUserIdAndIdInWithDetails(userId, uniqueItemIds);
        if (items.size() != uniqueItemIds.size()) {
            log.warn("Cart item mismatch for user {}: requested {}, found {}", userId, uniqueItemIds.size(), items.size());
            throw new BusinessException(ErrorCode.CART_ITEM_NOT_FOUND);
        }

        // 2. Validate 5-Tier Gatekeeper, Anti-Self-Buying, Live Price & Stock
        orderPricingEngine.validateCartItemsGatekeeper(userId, items);

        // 3. Calculate pricing, shipping & vouchers via shared OrderPricingEngine (Zero DB Lock)
        PricingCalculationResult calc = orderPricingEngine.calculate(
                userId,
                items,
                request.shopVoucherIds(),
                request.platformVoucherId(),
                request.platformShippingVoucherId()
        );

        return new CartPreviewResponse(
                calc.totalProductAmount(),
                calc.totalShippingFee(),
                calc.totalShopDiscountAmount(),
                calc.totalPlatformDiscountAmount(),
                calc.totalSavedAmount(),
                calc.finalProductAmount(),
                calc.finalShippingFee(),
                calc.finalTotalAmount(),
                calc.totalSelectedItems(),
                calc.shops(),
                calc.warnings()
        );
    }
}
