package com.techhub.modules.cart.service;

import com.techhub.exception.BusinessException;
import com.techhub.exception.ErrorCode;
import com.techhub.modules.cart.dto.response.AppliedVoucherPreviewResponse;
import com.techhub.modules.cart.dto.response.CartItemPreviewResponse;
import com.techhub.modules.cart.dto.response.ShopCartPreviewGroupResponse;
import com.techhub.modules.cart.entity.CartItem;
import com.techhub.modules.category.entity.Category;
import com.techhub.modules.category.enums.CategoryStatus;
import com.techhub.modules.product.entity.Product;
import com.techhub.modules.product.entity.ProductImage;
import com.techhub.modules.product.entity.ProductVariant;
import com.techhub.modules.product.enums.ProductApprovalStatus;
import com.techhub.modules.product.enums.ProductVariantStatus;
import com.techhub.modules.product.enums.ProductVisibilityStatus;
import com.techhub.modules.product.repository.ProductImageRepository;
import com.techhub.modules.seller.entity.Seller;
import com.techhub.modules.shipping.entity.ShippingOption;
import com.techhub.modules.shipping.repository.ShippingOptionRepository;
import com.techhub.modules.shop.entity.Shop;
import com.techhub.modules.shop.enums.ShopStatus;
import com.techhub.modules.user.enums.UserStatus;
import com.techhub.modules.voucher.entity.Voucher;
import com.techhub.modules.voucher.enums.DiscountType;
import com.techhub.modules.voucher.enums.VoucherAppliesTo;
import com.techhub.modules.voucher.enums.VoucherRedemptionStatus;
import com.techhub.modules.voucher.enums.VoucherType;
import com.techhub.modules.voucher.repository.VoucherRedemptionRepository;
import com.techhub.modules.voucher.repository.VoucherRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Shared read-only pricing & voucher calculation engine for Cart Preview and Checkout Preview.
 * Enforces 5-Tier Gatekeeper, 7-Step Voucher Gatekeeper (BR-16E), DEFAULT_PLATFORM_SHIPPING_FEE,
 * and Two-Tier Pro-Rata Allocation (BR-16C) with Zero DB Lock.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class OrderPricingEngine {

    public static final BigDecimal DEFAULT_PLATFORM_SHIPPING_FEE = BigDecimal.valueOf(30000).setScale(2, RoundingMode.HALF_UP);
    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final ProductImageRepository productImageRepository;
    private final ShippingOptionRepository shippingOptionRepository;
    private final VoucherRepository voucherRepository;
    private final VoucherRedemptionRepository voucherRedemptionRepository;

    public void validateCartItemsGatekeeper(UUID userId, List<CartItem> items) {
        for (CartItem item : items) {
            Product product = item.getProduct();
            ProductVariant variant = item.getProductVariant();
            Shop shop = (product != null) ? product.getShop() : null;

            // Anti-Self-Buying Prevention (BR-11B / BR-11E)
            if (shop != null && shop.getSeller() != null && shop.getSeller().getUser() != null) {
                Seller seller = shop.getSeller();
                if (userId != null && userId.equals(seller.getUser().getId())) {
                    log.warn("Buyer {} attempted to purchase own product from shop {}", userId, shop.getId());
                    throw new BusinessException(ErrorCode.CANNOT_ADD_OWN_PRODUCT);
                }
                if (seller.getUser().getStatus() != UserStatus.ACTIVE) {
                    throw new BusinessException(ErrorCode.SHOP_NOT_ACTIVE);
                }
            }

            // Shop Status Check
            if (shop == null || shop.getStatus() == ShopStatus.BANNED || shop.getStatus() == ShopStatus.SUSPENDED) {
                throw new BusinessException(ErrorCode.SHOP_NOT_ACTIVE);
            }
            if (shop.getStatus() == ShopStatus.PAUSED) {
                throw new BusinessException(ErrorCode.SHOP_IS_PAUSED);
            }

            // Product Status Check
            if (product == null || product.isDeleted() || product.isSuspended()
                    || product.getVisibilityStatus() != ProductVisibilityStatus.PUBLISHED
                    || product.getApprovalStatus() != ProductApprovalStatus.APPROVED) {
                throw new BusinessException(ErrorCode.PRODUCT_NOT_APPROVED);
            }

            // Category Status Check (BR-11A)
            Category category = product.getCategory();
            if (category != null && category.getStatus() == CategoryStatus.INACTIVE) {
                throw new BusinessException(ErrorCode.CATEGORY_INACTIVE);
            }

            // Variant Status, Live Price & Stock Check (BR-11G / BR-12B)
            if (variant == null || variant.isDeleted() || variant.getStatus() != ProductVariantStatus.ACTIVE) {
                throw new BusinessException(ErrorCode.NO_ACTIVE_VARIANT);
            }
            if (variant.getPrice() == null || variant.getPrice().compareTo(BigDecimal.ZERO) <= 0) {
                throw new BusinessException(ErrorCode.INVALID_PRICE_RANGE);
            }
            if (item.getQuantity() <= 0 || item.getQuantity() > 999) {
                throw new BusinessException(ErrorCode.INVALID_QUANTITY);
            }
            if (variant.getStockQuantity() < item.getQuantity()) {
                throw new BusinessException(ErrorCode.INSUFFICIENT_STOCK);
            }
        }
    }

    @Transactional(readOnly = true)
    public PricingCalculationResult calculate(
            UUID userId,
            List<CartItem> items,
            List<UUID> shopVoucherIds,
            UUID platformVoucherId,
            UUID platformShippingVoucherId
    ) {
        // 1. Fallback Image Resolution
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

        List<String> warnings = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();

        // 2. Group items by Shop (preserving order - BR-13)
        Map<UUID, List<CartItem>> itemsByShopId = new LinkedHashMap<>();
        Map<UUID, Shop> shopMap = new LinkedHashMap<>();
        for (CartItem item : items) {
            UUID sId = item.getProduct().getShop().getId();
            itemsByShopId.computeIfAbsent(sId, k -> new ArrayList<>()).add(item);
            shopMap.putIfAbsent(sId, item.getProduct().getShop());
        }

        // 3. Batch Fetch Shipping Options (Zero N+1) with DEFAULT_PLATFORM_SHIPPING_FEE fallback
        Map<UUID, BigDecimal> shopShippingFeeMap = new HashMap<>();
        List<ShippingOption> shippingOptions = shippingOptionRepository.findByShopIdIn(shopMap.keySet());
        for (ShippingOption so : shippingOptions) {
            if (so.getShop() != null && so.isActive() && so.getShippingFee() != null) {
                shopShippingFeeMap.put(so.getShop().getId(), so.getShippingFee().setScale(2, RoundingMode.HALF_UP));
            }
        }
        for (UUID sId : shopMap.keySet()) {
            shopShippingFeeMap.putIfAbsent(sId, DEFAULT_PLATFORM_SHIPPING_FEE);
        }

        // 4. Collect Candidate Vouchers & Batch Fetch User Redemption Quota (BR-16E - Zero N+1)
        Set<UUID> allCandidateVoucherIds = new HashSet<>();
        if (shopVoucherIds != null) {
            shopVoucherIds.stream().filter(Objects::nonNull).forEach(allCandidateVoucherIds::add);
        }
        if (platformVoucherId != null) {
            allCandidateVoucherIds.add(platformVoucherId);
        }
        if (platformShippingVoucherId != null) {
            allCandidateVoucherIds.add(platformShippingVoucherId);
        }

        Map<UUID, Long> userVoucherUsageMap = new HashMap<>();
        if (!allCandidateVoucherIds.isEmpty()) {
            List<Object[]> redemptions = voucherRedemptionRepository.countByUserIdAndVoucherIdInAndStatusIn(
                    userId,
                    allCandidateVoucherIds,
                    List.of(VoucherRedemptionStatus.RESERVED, VoucherRedemptionStatus.REDEEMED)
            );
            for (Object[] row : redemptions) {
                UUID vId = (UUID) row[0];
                Long count = (row[1] instanceof Number n) ? n.longValue() : 0L;
                userVoucherUsageMap.put(vId, count);
            }
        }

        // 5. Fetch & Filter Shop Vouchers (BR-16E 7-Step Gatekeeper)
        Map<UUID, Voucher> shopProductVoucherMap = new HashMap<>();
        Map<UUID, Voucher> shopShippingVoucherMap = new HashMap<>();
        if (shopVoucherIds != null && !shopVoucherIds.isEmpty()) {
            List<UUID> uniqueShopVoucherIds = shopVoucherIds.stream()
                    .filter(Objects::nonNull)
                    .distinct()
                    .toList();
            if (!uniqueShopVoucherIds.isEmpty()) {
                List<Voucher> fetchedShopVouchers = voucherRepository.findAllWithShopByIdIn(uniqueShopVoucherIds);
                Map<UUID, Voucher> shopVoucherById = fetchedShopVouchers.stream()
                        .collect(Collectors.toMap(Voucher::getId, v -> v, (existing, replacement) -> existing));

                for (UUID vId : uniqueShopVoucherIds) {
                    Voucher sv = shopVoucherById.get(vId);
                    if (sv == null) {
                        warnings.add("Mã giảm giá cửa hàng không tồn tại");
                        continue;
                    }
                    if (sv.getType() != VoucherType.SHOP || sv.getShop() == null) {
                        warnings.add("Mã giảm giá " + sv.getCode() + " không phải voucher dành cho cửa hàng");
                        continue;
                    }
                    if (!itemsByShopId.containsKey(sv.getShop().getId())) {
                        warnings.add("Mã giảm giá " + sv.getCode() + " không thuộc gian hàng trong đơn");
                        continue;
                    }
                    if (sv.getStartDate() != null && sv.getStartDate().isAfter(now)) {
                        warnings.add("Mã giảm giá " + sv.getCode() + " chưa đến thời gian áp dụng (Bắt đầu từ " + sv.getStartDate().format(DATE_FORMATTER) + ")");
                        continue;
                    }
                    if (sv.getEndDate() != null && sv.getEndDate().isBefore(now)) {
                        warnings.add("Mã giảm giá " + sv.getCode() + " đã hết hạn sử dụng vào ngày " + sv.getEndDate().format(DATE_FORMATTER));
                        continue;
                    }
                    int usedCount = sv.getUsedCount() != null ? sv.getUsedCount() : 0;
                    int reservedCount = sv.getReservedCount() != null ? sv.getReservedCount() : 0;
                    if (sv.getUsageLimit() != null && (usedCount + reservedCount) >= sv.getUsageLimit()) {
                        warnings.add("Mã giảm giá " + sv.getCode() + " đã hết lượt sử dụng trên toàn hệ thống (Hết slot)");
                        continue;
                    }
                    long buyerUsed = userVoucherUsageMap.getOrDefault(sv.getId(), 0L);
                    int perUserLimit = sv.getUsageLimitPerUser() != null ? sv.getUsageLimitPerUser() : 1;
                    if (buyerUsed >= perUserLimit) {
                        warnings.add("Bạn đã sử dụng hết số lượt cho phép (" + perUserLimit + " lượt) của mã giảm giá " + sv.getCode());
                        continue;
                    }

                    if (sv.getAppliesTo() == VoucherAppliesTo.PRODUCT) {
                        if (shopProductVoucherMap.containsKey(sv.getShop().getId())) {
                            warnings.add("Shop " + sv.getShop().getName() + " chỉ áp dụng tối đa 1 voucher sản phẩm. Đã bỏ qua mã " + sv.getCode());
                        } else {
                            shopProductVoucherMap.put(sv.getShop().getId(), sv);
                        }
                    } else if (sv.getAppliesTo() == VoucherAppliesTo.SHIPPING_FEE) {
                        if (shopShippingVoucherMap.containsKey(sv.getShop().getId())) {
                            warnings.add("Shop " + sv.getShop().getName() + " chỉ áp dụng tối đa 1 voucher vận chuyển. Đã bỏ qua mã " + sv.getCode());
                        } else {
                            shopShippingVoucherMap.put(sv.getShop().getId(), sv);
                        }
                    }
                }
            }
        }

        // 6. Pass 1: Shop Subtotals, Shipping Fees & Shop Vouchers
        BigDecimal totalProductAmount = BigDecimal.ZERO;
        BigDecimal totalShippingFee = BigDecimal.ZERO;
        BigDecimal totalShopProductDiscount = BigDecimal.ZERO;
        BigDecimal totalShopShippingDiscount = BigDecimal.ZERO;

        Map<UUID, BigDecimal> shopSubtotalMap = new LinkedHashMap<>();
        Map<UUID, BigDecimal> shopProductDiscountMap = new LinkedHashMap<>();
        Map<UUID, BigDecimal> shopBaseProductAmountMap = new LinkedHashMap<>();
        Map<UUID, BigDecimal> shopShippingDiscountMap = new LinkedHashMap<>();
        Map<UUID, BigDecimal> shopBaseShippingFeeMap = new LinkedHashMap<>();
        Map<UUID, List<AppliedVoucherPreviewResponse>> shopAppliedVouchersMap = new LinkedHashMap<>();
        Map<UUID, List<CartItemPreviewResponse>> rawItemPreviewsMap = new LinkedHashMap<>();

        for (Map.Entry<UUID, List<CartItem>> entry : itemsByShopId.entrySet()) {
            UUID shopId = entry.getKey();
            Shop shop = shopMap.get(shopId);
            List<CartItem> shopItems = entry.getValue();

            BigDecimal shopSubtotal = BigDecimal.ZERO;
            List<CartItemPreviewResponse> rawItems = new ArrayList<>();

            for (CartItem item : shopItems) {
                Product product = item.getProduct();
                ProductVariant variant = item.getProductVariant();

                BigDecimal livePrice = (variant.getPrice() != null)
                        ? variant.getPrice().setScale(2, RoundingMode.HALF_UP)
                        : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
                int quantity = item.getQuantity();
                BigDecimal originalSubtotal = livePrice.multiply(BigDecimal.valueOf(quantity)).setScale(2, RoundingMode.HALF_UP);
                shopSubtotal = shopSubtotal.add(originalSubtotal);

                String imageUrl = (variant.getImageUrl() != null && !variant.getImageUrl().isBlank())
                        ? variant.getImageUrl()
                        : fallbackCoverMap.get(product.getId());

                rawItems.add(new CartItemPreviewResponse(
                        item.getId(),
                        variant.getId(),
                        product.getName(),
                        variant.getVariantName(),
                        imageUrl,
                        livePrice,
                        quantity,
                        originalSubtotal,
                        BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                        livePrice,
                        originalSubtotal
                ));
            }

            shopSubtotalMap.put(shopId, shopSubtotal);
            rawItemPreviewsMap.put(shopId, rawItems);
            totalProductAmount = totalProductAmount.add(shopSubtotal);

            BigDecimal shopShippingFee = shopShippingFeeMap.getOrDefault(shopId, DEFAULT_PLATFORM_SHIPPING_FEE);
            totalShippingFee = totalShippingFee.add(shopShippingFee);

            List<AppliedVoucherPreviewResponse> appliedVouchers = new ArrayList<>();

            // 6a. Shop Product Voucher
            BigDecimal shopProductDiscount = BigDecimal.ZERO;
            Voucher shopProductVoucher = shopProductVoucherMap.get(shopId);
            if (shopProductVoucher != null) {
                BigDecimal minOrder = shopProductVoucher.getMinOrderAmount() != null ? shopProductVoucher.getMinOrderAmount() : BigDecimal.ZERO;
                if (shopSubtotal.compareTo(minOrder) < 0) {
                    long roundedUpsell = minOrder.subtract(shopSubtotal).setScale(0, RoundingMode.HALF_UP).longValue();
                    String formattedUpsell = String.format(Locale.GERMAN, "%,d", roundedUpsell);
                    warnings.add("Voucher " + shopProductVoucher.getCode() + " yêu cầu đơn từ shop " + shop.getName() + " tối thiểu thêm " + formattedUpsell + "₫");
                } else {
                    shopProductDiscount = calculateDiscount(shopProductVoucher, shopSubtotal);
                    appliedVouchers.add(new AppliedVoucherPreviewResponse(
                            shopProductVoucher.getId(),
                            shopProductVoucher.getCode(),
                            shopProductVoucher.getName(),
                            shopProductDiscount
                    ));
                }
            }

            // 6b. Shop Shipping Voucher
            BigDecimal shopShippingDiscount = BigDecimal.ZERO;
            Voucher shopShippingVoucher = shopShippingVoucherMap.get(shopId);
            if (shopShippingVoucher != null) {
                BigDecimal minOrder = shopShippingVoucher.getMinOrderAmount() != null ? shopShippingVoucher.getMinOrderAmount() : BigDecimal.ZERO;
                if (shopSubtotal.compareTo(minOrder) < 0) {
                    long roundedUpsell = minOrder.subtract(shopSubtotal).setScale(0, RoundingMode.HALF_UP).longValue();
                    String formattedUpsell = String.format(Locale.GERMAN, "%,d", roundedUpsell);
                    warnings.add("Voucher " + shopShippingVoucher.getCode() + " yêu cầu đơn từ shop " + shop.getName() + " tối thiểu thêm " + formattedUpsell + "₫");
                } else {
                    shopShippingDiscount = calculateDiscount(shopShippingVoucher, shopShippingFee);
                    appliedVouchers.add(new AppliedVoucherPreviewResponse(
                            shopShippingVoucher.getId(),
                            shopShippingVoucher.getCode(),
                            shopShippingVoucher.getName(),
                            shopShippingDiscount
                    ));
                }
            }

            shopProductDiscountMap.put(shopId, shopProductDiscount);
            BigDecimal shopBaseProductAmount = shopSubtotal.subtract(shopProductDiscount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            shopBaseProductAmountMap.put(shopId, shopBaseProductAmount);
            totalShopProductDiscount = totalShopProductDiscount.add(shopProductDiscount);

            shopShippingDiscountMap.put(shopId, shopShippingDiscount);
            BigDecimal shopBaseShippingFee = shopShippingFee.subtract(shopShippingDiscount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            shopBaseShippingFeeMap.put(shopId, shopBaseShippingFee);
            totalShopShippingDiscount = totalShopShippingDiscount.add(shopShippingDiscount);

            shopAppliedVouchersMap.put(shopId, appliedVouchers);
        }

        // 7. Evaluate Platform Vouchers (Tier 1: Sàn -> Shop)
        BigDecimal totalPlatformProductDiscount = BigDecimal.ZERO;
        BigDecimal totalBaseProductAmount = totalProductAmount.subtract(totalShopProductDiscount).max(BigDecimal.ZERO);

        if (platformVoucherId != null) {
            Optional<Voucher> platVoucherOpt = voucherRepository.findWithShopById(platformVoucherId);
            if (platVoucherOpt.isEmpty()) {
                warnings.add("Mã giảm giá toàn sàn không tồn tại");
            } else {
                Voucher pv = platVoucherOpt.get();
                if (pv.getType() != VoucherType.PLATFORM || pv.getShop() != null || pv.getAppliesTo() != VoucherAppliesTo.PRODUCT) {
                    warnings.add("Mã giảm giá toàn sàn " + pv.getCode() + " không phải voucher sản phẩm toàn sàn");
                } else if (isVoucherGatekeeperValid(pv, now, userVoucherUsageMap, warnings)) {
                    BigDecimal minOrder = pv.getMinOrderAmount() != null ? pv.getMinOrderAmount() : BigDecimal.ZERO;
                    if (totalBaseProductAmount.compareTo(minOrder) < 0) {
                        long roundedUpsell = minOrder.subtract(totalBaseProductAmount).setScale(0, RoundingMode.HALF_UP).longValue();
                        String formattedUpsell = String.format(Locale.GERMAN, "%,d", roundedUpsell);
                        warnings.add("Voucher toàn sàn " + pv.getCode() + " yêu cầu giá trị đơn tối thiểu thêm " + formattedUpsell + "₫");
                    } else {
                        totalPlatformProductDiscount = calculateDiscount(pv, totalBaseProductAmount);
                    }
                }
            }
        }

        BigDecimal totalPlatformShippingDiscount = BigDecimal.ZERO;
        BigDecimal totalBaseShippingFee = totalShippingFee.subtract(totalShopShippingDiscount).max(BigDecimal.ZERO);

        if (platformShippingVoucherId != null) {
            Optional<Voucher> platShipVoucherOpt = voucherRepository.findWithShopById(platformShippingVoucherId);
            if (platShipVoucherOpt.isEmpty()) {
                warnings.add("Mã vận chuyển toàn sàn không tồn tại");
            } else {
                Voucher psv = platShipVoucherOpt.get();
                if (psv.getType() != VoucherType.PLATFORM || psv.getShop() != null || psv.getAppliesTo() != VoucherAppliesTo.SHIPPING_FEE) {
                    warnings.add("Mã vận chuyển toàn sàn " + psv.getCode() + " không phải voucher vận chuyển toàn sàn");
                } else if (isVoucherGatekeeperValid(psv, now, userVoucherUsageMap, warnings)) {
                    BigDecimal minOrder = psv.getMinOrderAmount() != null ? psv.getMinOrderAmount() : BigDecimal.ZERO;
                    if (totalProductAmount.compareTo(minOrder) < 0) {
                        long roundedUpsell = minOrder.subtract(totalProductAmount).setScale(0, RoundingMode.HALF_UP).longValue();
                        String formattedUpsell = String.format(Locale.GERMAN, "%,d", roundedUpsell);
                        warnings.add("Voucher FreeShip " + psv.getCode() + " yêu cầu tổng tiền hàng tối thiểu thêm " + formattedUpsell + "₫");
                    } else {
                        totalPlatformShippingDiscount = calculateDiscount(psv, totalBaseShippingFee);
                    }
                }
            }
        }

        // 8. Allocate Platform Discounts Pro-Rata to Shops (Tier 1)
        Map<UUID, BigDecimal> allocatedPlatformProductDiscountMap = allocateProRataToShops(
                totalPlatformProductDiscount, totalBaseProductAmount, shopBaseProductAmountMap);
        Map<UUID, BigDecimal> allocatedPlatformShippingDiscountMap = allocateProRataToShops(
                totalPlatformShippingDiscount, totalBaseShippingFee, shopBaseShippingFeeMap);

        // 9. Tier 2 Pro-Rata (Shop -> Items) & Build ShopCartPreviewGroupResponse
        List<ShopCartPreviewGroupResponse> shopPreviewGroups = new ArrayList<>();

        for (UUID sId : shopMap.keySet()) {
            Shop shop = shopMap.get(sId);
            BigDecimal shopSubtotal = shopSubtotalMap.get(sId);
            BigDecimal shippingFee = shopShippingFeeMap.getOrDefault(sId, DEFAULT_PLATFORM_SHIPPING_FEE);
            BigDecimal shopProductDiscount = shopProductDiscountMap.getOrDefault(sId, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
            BigDecimal shopShippingDiscount = shopShippingDiscountMap.getOrDefault(sId, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
            BigDecimal allocatedPlatformProduct = allocatedPlatformProductDiscountMap.getOrDefault(sId, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
            BigDecimal allocatedPlatformShipping = allocatedPlatformShippingDiscountMap.getOrDefault(sId, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));

            BigDecimal finalShippingFee = shippingFee.subtract(shopShippingDiscount).subtract(allocatedPlatformShipping)
                    .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);

            BigDecimal totalProductDiscountForShop = shopProductDiscount.add(allocatedPlatformProduct).min(shopSubtotal);
            BigDecimal shopDiscountAmount = shopProductDiscount.add(shopShippingDiscount)
                    .add(allocatedPlatformProduct).add(allocatedPlatformShipping).setScale(2, RoundingMode.HALF_UP);

            BigDecimal shopFinalAmount = shopSubtotal.subtract(shopProductDiscount).subtract(allocatedPlatformProduct)
                    .max(BigDecimal.ZERO).add(finalShippingFee).setScale(2, RoundingMode.HALF_UP);

            List<CartItemPreviewResponse> finalItems = allocateProRataToItems(
                    rawItemPreviewsMap.get(sId), shopSubtotal, totalProductDiscountForShop);

            List<AppliedVoucherPreviewResponse> appliedVouchers = shopAppliedVouchersMap.getOrDefault(sId, List.of());
            AppliedVoucherPreviewResponse primaryVoucher = appliedVouchers.isEmpty() ? null : appliedVouchers.get(0);

            shopPreviewGroups.add(new ShopCartPreviewGroupResponse(
                    sId,
                    shop.getName(),
                    shopSubtotal,
                    shippingFee,
                    shopProductDiscount,
                    shopShippingDiscount,
                    allocatedPlatformProduct,
                    allocatedPlatformShipping,
                    finalShippingFee,
                    shopDiscountAmount,
                    shopFinalAmount,
                    primaryVoucher,
                    appliedVouchers,
                    finalItems
            ));
        }

        // 10. Aggregate Grand Totals (BR-14 Zero-Negative Constraint)
        BigDecimal totalShopDiscountAmount = totalShopProductDiscount.add(totalShopShippingDiscount).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalPlatformDiscountAmount = totalPlatformProductDiscount.add(totalPlatformShippingDiscount).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalSavedAmount = totalShopDiscountAmount.add(totalPlatformDiscountAmount).setScale(2, RoundingMode.HALF_UP);

        BigDecimal finalProductAmount = totalProductAmount.subtract(totalShopProductDiscount).subtract(totalPlatformProductDiscount)
                .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal finalShippingFee = totalShippingFee.subtract(totalShopShippingDiscount).subtract(totalPlatformShippingDiscount)
                .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal finalTotalAmount = finalProductAmount.add(finalShippingFee).setScale(2, RoundingMode.HALF_UP);

        int totalSelectedItems = items.stream().mapToInt(CartItem::getQuantity).sum();

        return new PricingCalculationResult(
                totalProductAmount.setScale(2, RoundingMode.HALF_UP),
                totalShippingFee.setScale(2, RoundingMode.HALF_UP),
                totalShopDiscountAmount,
                totalPlatformDiscountAmount,
                totalSavedAmount,
                finalProductAmount,
                finalShippingFee,
                finalTotalAmount,
                totalSelectedItems,
                shopPreviewGroups,
                warnings
        );
    }

    private boolean isVoucherGatekeeperValid(
            Voucher v,
            LocalDateTime now,
            Map<UUID, Long> userVoucherUsageMap,
            List<String> warnings
    ) {
        if (v.getStartDate() != null && v.getStartDate().isAfter(now)) {
            warnings.add("Mã giảm giá " + v.getCode() + " chưa đến thời gian áp dụng (Bắt đầu từ " + v.getStartDate().format(DATE_FORMATTER) + ")");
            return false;
        }
        if (v.getEndDate() != null && v.getEndDate().isBefore(now)) {
            warnings.add("Mã giảm giá " + v.getCode() + " đã hết hạn sử dụng vào ngày " + v.getEndDate().format(DATE_FORMATTER));
            return false;
        }
        int used = v.getUsedCount() != null ? v.getUsedCount() : 0;
        int reserved = v.getReservedCount() != null ? v.getReservedCount() : 0;
        if (v.getUsageLimit() != null && (used + reserved) >= v.getUsageLimit()) {
            warnings.add("Mã giảm giá " + v.getCode() + " đã hết lượt sử dụng trên toàn hệ thống (Hết slot)");
            return false;
        }
        int perUserLimit = v.getUsageLimitPerUser() != null ? v.getUsageLimitPerUser() : 1;
        if (userVoucherUsageMap.getOrDefault(v.getId(), 0L) >= perUserLimit) {
            warnings.add("Bạn đã sử dụng hết số lượt cho phép (" + perUserLimit + " lượt) của mã " + v.getCode());
            return false;
        }
        return true;
    }

    private BigDecimal calculateDiscount(Voucher voucher, BigDecimal baseAmount) {
        if (baseAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }
        BigDecimal discount;
        if (voucher.getDiscountType() == DiscountType.FIXED_AMOUNT) {
            discount = voucher.getDiscountValue().min(baseAmount);
        } else {
            BigDecimal raw = baseAmount.multiply(voucher.getDiscountValue())
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            if (voucher.getMaxDiscountAmount() != null) {
                raw = raw.min(voucher.getMaxDiscountAmount());
            }
            discount = raw.min(baseAmount);
        }
        return discount.setScale(2, RoundingMode.HALF_UP);
    }

    private Map<UUID, BigDecimal> allocateProRataToShops(
            BigDecimal totalDiscount,
            BigDecimal totalBase,
            Map<UUID, BigDecimal> shopBaseMap
    ) {
        Map<UUID, BigDecimal> allocatedMap = new HashMap<>();
        if (totalDiscount.compareTo(BigDecimal.ZERO) <= 0 || totalBase.compareTo(BigDecimal.ZERO) <= 0) {
            return allocatedMap;
        }
        BigDecimal allocatedSum = BigDecimal.ZERO;
        UUID maxShopId = null;
        BigDecimal maxBase = BigDecimal.valueOf(-1);

        for (Map.Entry<UUID, BigDecimal> entry : shopBaseMap.entrySet()) {
            UUID sId = entry.getKey();
            BigDecimal base = entry.getValue();
            if (base.compareTo(maxBase) > 0) {
                maxBase = base;
                maxShopId = sId;
            }
            BigDecimal allocated = totalDiscount.multiply(base)
                    .divide(totalBase, 2, RoundingMode.HALF_UP)
                    .min(base);
            allocatedMap.put(sId, allocated);
            allocatedSum = allocatedSum.add(allocated);
        }

        BigDecimal diff = totalDiscount.subtract(allocatedSum);
        if (diff.compareTo(BigDecimal.ZERO) != 0 && maxShopId != null) {
            BigDecimal current = allocatedMap.get(maxShopId);
            allocatedMap.put(maxShopId, current.add(diff).max(BigDecimal.ZERO));
        }
        return allocatedMap;
    }

    private List<CartItemPreviewResponse> allocateProRataToItems(
            List<CartItemPreviewResponse> rawItems,
            BigDecimal shopSubtotal,
            BigDecimal totalProductDiscountForShop
    ) {
        if (totalProductDiscountForShop.compareTo(BigDecimal.ZERO) <= 0 || shopSubtotal.compareTo(BigDecimal.ZERO) <= 0) {
            return new ArrayList<>(rawItems);
        }

        List<CartItemPreviewResponse> finalItems = new ArrayList<>(rawItems.size());
        BigDecimal allocatedSum = BigDecimal.ZERO;
        int maxItemIndex = -1;
        BigDecimal maxItemSubtotal = BigDecimal.valueOf(-1);

        for (int i = 0; i < rawItems.size(); i++) {
            CartItemPreviewResponse item = rawItems.get(i);
            if (item.originalSubtotal().compareTo(maxItemSubtotal) > 0) {
                maxItemSubtotal = item.originalSubtotal();
                maxItemIndex = i;
            }

            BigDecimal itemDiscount = totalProductDiscountForShop.multiply(item.originalSubtotal())
                    .divide(shopSubtotal, 2, RoundingMode.HALF_UP)
                    .min(item.originalSubtotal());
            allocatedSum = allocatedSum.add(itemDiscount);

            BigDecimal finalItemSubtotal = item.originalSubtotal().subtract(itemDiscount).max(BigDecimal.ZERO);
            int qty = Math.max(1, item.quantity());
            BigDecimal discountedUnitPrice = finalItemSubtotal.divide(BigDecimal.valueOf(qty), 2, RoundingMode.HALF_UP);

            finalItems.add(new CartItemPreviewResponse(
                    item.cartItemId(),
                    item.productVariantId(),
                    item.productName(),
                    item.variantName(),
                    item.imageUrl(),
                    item.originalPrice(),
                    item.quantity(),
                    item.originalSubtotal(),
                    itemDiscount,
                    discountedUnitPrice,
                    finalItemSubtotal
            ));
        }

        BigDecimal diff = totalProductDiscountForShop.subtract(allocatedSum);
        if (diff.compareTo(BigDecimal.ZERO) != 0 && maxItemIndex >= 0) {
            CartItemPreviewResponse maxItem = finalItems.get(maxItemIndex);
            BigDecimal adjustedDiscount = maxItem.itemDiscountAmount().add(diff)
                    .max(BigDecimal.ZERO).min(maxItem.originalSubtotal());
            BigDecimal adjustedFinalSubtotal = maxItem.originalSubtotal().subtract(adjustedDiscount).max(BigDecimal.ZERO);
            int qty = Math.max(1, maxItem.quantity());
            BigDecimal adjustedUnitPrice = adjustedFinalSubtotal.divide(BigDecimal.valueOf(qty), 2, RoundingMode.HALF_UP);

            finalItems.set(maxItemIndex, new CartItemPreviewResponse(
                    maxItem.cartItemId(),
                    maxItem.productVariantId(),
                    maxItem.productName(),
                    maxItem.variantName(),
                    maxItem.imageUrl(),
                    maxItem.originalPrice(),
                    maxItem.quantity(),
                    maxItem.originalSubtotal(),
                    adjustedDiscount,
                    adjustedUnitPrice,
                    adjustedFinalSubtotal
            ));
        }

        return finalItems;
    }
}
