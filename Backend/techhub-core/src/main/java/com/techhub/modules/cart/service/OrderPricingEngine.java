package com.techhub.modules.cart.service;

import com.techhub.common.PurchaseEligibilityGatekeeper;
import com.techhub.exception.BusinessException;
import com.techhub.exception.ErrorCode;
import com.techhub.modules.cart.dto.response.AppliedVoucherPreviewResponse;
import com.techhub.modules.cart.dto.response.CartItemPreviewResponse;
import com.techhub.modules.cart.dto.response.ShopCartPreviewGroupResponse;
import com.techhub.modules.cart.entity.CartItem;
import com.techhub.modules.cart.service.pricing.PricingDataLoader;
import com.techhub.modules.cart.service.pricing.PricingDataLoader.VoucherContext;
import com.techhub.modules.cart.service.pricing.ProRataAllocator;
import com.techhub.modules.cart.service.pricing.VoucherEvaluator;
import com.techhub.modules.cart.service.pricing.VoucherEvaluator.ShopVoucherSelection;
import com.techhub.modules.product.entity.Product;
import com.techhub.modules.product.entity.ProductVariant;
import com.techhub.modules.product.repository.ProductImageRepository;
import com.techhub.modules.shipping.repository.ShippingOptionRepository;
import com.techhub.modules.shop.entity.Shop;
import com.techhub.modules.voucher.entity.Voucher;
import com.techhub.modules.voucher.enums.VoucherAppliesTo;
import com.techhub.modules.voucher.repository.VoucherRedemptionRepository;
import com.techhub.modules.voucher.repository.VoucherRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Orchestrator for read-only pricing & voucher calculation across Cart Preview and Checkout.
 * Delegates data loading ({@link PricingDataLoader}), voucher evaluation ({@link VoucherEvaluator}),
 * and two-tier pro-rata allocation ({@link ProRataAllocator}) to dedicated SRP collaborators.
 */
@Component
@Slf4j
public class OrderPricingEngine {

    public static final BigDecimal DEFAULT_PLATFORM_SHIPPING_FEE = PricingDataLoader.DEFAULT_PLATFORM_SHIPPING_FEE;

    private final PurchaseEligibilityGatekeeper purchaseEligibilityGatekeeper;
    private final PricingDataLoader pricingDataLoader;
    private final VoucherEvaluator voucherEvaluator;
    private final ProRataAllocator proRataAllocator;

    @Autowired
    public OrderPricingEngine(
            PurchaseEligibilityGatekeeper purchaseEligibilityGatekeeper,
            PricingDataLoader pricingDataLoader,
            VoucherEvaluator voucherEvaluator,
            ProRataAllocator proRataAllocator
    ) {
        this.purchaseEligibilityGatekeeper = purchaseEligibilityGatekeeper;
        this.pricingDataLoader = pricingDataLoader;
        this.voucherEvaluator = voucherEvaluator;
        this.proRataAllocator = proRataAllocator;
    }

    /**
     * Convenience constructor preserving compatibility for standalone unit test instantiation.
     */
    public OrderPricingEngine(
            ProductImageRepository productImageRepository,
            ShippingOptionRepository shippingOptionRepository,
            VoucherRepository voucherRepository,
            VoucherRedemptionRepository voucherRedemptionRepository,
            PurchaseEligibilityGatekeeper purchaseEligibilityGatekeeper
    ) {
        this(
                purchaseEligibilityGatekeeper,
                new PricingDataLoader(
                        productImageRepository,
                        shippingOptionRepository,
                        voucherRepository,
                        voucherRedemptionRepository
                ),
                new VoucherEvaluator(),
                new ProRataAllocator()
        );
    }

    public void validateCartItemsGatekeeper(UUID userId, List<CartItem> items) {
        for (CartItem item : items) {
            Product product = item.getProduct();
            ProductVariant variant = item.getProductVariant();

            purchaseEligibilityGatekeeper.validateOrThrow(userId, product, variant);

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
        return calculateCore(userId, items, shopVoucherIds, platformVoucherId, platformShippingVoucherId, false, null, null);
    }

    /**
     * Strict mode used inside CheckoutServiceImpl#placeOrder active transaction.
     */
    public PricingCalculationResult calculateStrict(
            UUID userId,
            List<CartItem> items,
            List<UUID> shopVoucherIds,
            UUID platformVoucherId,
            UUID platformShippingVoucherId,
            Map<UUID, Voucher> preloadedVoucherMap,
            Map<UUID, Long> preloadedUserUsageMap
    ) {
        return calculateCore(userId, items, shopVoucherIds, platformVoucherId, platformShippingVoucherId, true, preloadedVoucherMap, preloadedUserUsageMap);
    }

    /**
     * Allocates a shop-level product discount pro-rata across items by their original subtotals.
     * Used when computing item-level commission bases without subtracting platform vouchers.
     */
    public Map<UUID, BigDecimal> calculateItemShopDiscounts(
            List<CartItemPreviewResponse> items,
            BigDecimal shopSubtotal,
            BigDecimal shopProductDiscount
    ) {
        return proRataAllocator.calculateItemShopDiscounts(items, shopSubtotal, shopProductDiscount);
    }

    private PricingCalculationResult calculateCore(
            UUID userId,
            List<CartItem> items,
            List<UUID> shopVoucherIds,
            UUID platformVoucherId,
            UUID platformShippingVoucherId,
            boolean strictMode,
            Map<UUID, Voucher> preloadedVoucherMap,
            Map<UUID, Long> preloadedUserUsageMap
    ) {
        List<String> warnings = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();

        Map<UUID, String> fallbackCoverMap = pricingDataLoader.resolveFallbackCoverImages(items);
        GroupedCartItems grouped = groupItemsByShop(items);
        Map<UUID, BigDecimal> shopShippingFeeMap = pricingDataLoader.resolveShopShippingFees(grouped.shopMap().keySet());

        VoucherContext voucherContext = pricingDataLoader.loadVoucherContext(
                userId, shopVoucherIds, platformVoucherId, platformShippingVoucherId,
                preloadedVoucherMap, preloadedUserUsageMap
        );
        ShopVoucherSelection shopVouchers = voucherEvaluator.selectValidShopVouchers(
                shopVoucherIds, grouped.itemsByShopId().keySet(), voucherContext, now, warnings, strictMode
        );

        ShopPassResult shopPass = computeShopPass(
                grouped, fallbackCoverMap, shopShippingFeeMap, shopVouchers, warnings, strictMode
        );

        BigDecimal totalBaseProductAmount = shopPass.totalProductAmount()
                .subtract(shopPass.totalShopProductDiscount())
                .max(BigDecimal.ZERO);
        BigDecimal totalPlatformProductDiscount = voucherEvaluator.evaluatePlatformVoucher(
                platformVoucherId,
                VoucherAppliesTo.PRODUCT,
                totalBaseProductAmount,
                totalBaseProductAmount,
                voucherContext,
                now,
                warnings,
                strictMode
        );

        BigDecimal totalBaseShippingFee = shopPass.totalShippingFee()
                .subtract(shopPass.totalShopShippingDiscount())
                .max(BigDecimal.ZERO);
        BigDecimal totalPlatformShippingDiscount = voucherEvaluator.evaluatePlatformVoucher(
                platformShippingVoucherId,
                VoucherAppliesTo.SHIPPING_FEE,
                shopPass.totalProductAmount(),
                totalBaseShippingFee,
                voucherContext,
                now,
                warnings,
                strictMode
        );

        List<ShopCartPreviewGroupResponse> shopPreviewGroups = buildShopPreviewGroups(
                grouped.shopMap(),
                shopShippingFeeMap,
                shopPass,
                totalPlatformProductDiscount,
                totalBaseProductAmount,
                totalPlatformShippingDiscount,
                totalBaseShippingFee
        );

        return aggregateGrandTotals(
                items,
                shopPass,
                totalPlatformProductDiscount,
                totalPlatformShippingDiscount,
                shopPreviewGroups,
                warnings
        );
    }

    private GroupedCartItems groupItemsByShop(List<CartItem> items) {
        Map<UUID, List<CartItem>> itemsByShopId = new LinkedHashMap<>();
        Map<UUID, Shop> shopMap = new LinkedHashMap<>();
        for (CartItem item : items) {
            UUID sId = item.getProduct().getShop().getId();
            itemsByShopId.computeIfAbsent(sId, k -> new ArrayList<>()).add(item);
            shopMap.putIfAbsent(sId, item.getProduct().getShop());
        }
        return new GroupedCartItems(itemsByShopId, shopMap);
    }

    private ShopPassResult computeShopPass(
            GroupedCartItems grouped,
            Map<UUID, String> fallbackCoverMap,
            Map<UUID, BigDecimal> shopShippingFeeMap,
            ShopVoucherSelection shopVouchers,
            List<String> warnings,
            boolean strictMode
    ) {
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

        for (Map.Entry<UUID, List<CartItem>> entry : grouped.itemsByShopId().entrySet()) {
            UUID shopId = entry.getKey();
            Shop shop = grouped.shopMap().get(shopId);

            List<CartItemPreviewResponse> rawItems = buildRawItemPreviews(entry.getValue(), fallbackCoverMap);
            BigDecimal shopSubtotal = rawItems.stream()
                    .map(CartItemPreviewResponse::originalSubtotal)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            shopSubtotalMap.put(shopId, shopSubtotal);
            rawItemPreviewsMap.put(shopId, rawItems);
            totalProductAmount = totalProductAmount.add(shopSubtotal);

            BigDecimal shopShippingFee = shopShippingFeeMap.getOrDefault(shopId, DEFAULT_PLATFORM_SHIPPING_FEE);
            totalShippingFee = totalShippingFee.add(shopShippingFee);

            List<AppliedVoucherPreviewResponse> appliedVouchers = new ArrayList<>();
            BigDecimal shopProductDiscount = voucherEvaluator.applyShopVoucher(
                    shopVouchers.productVouchers().get(shopId), shop, shopSubtotal, shopSubtotal,
                    appliedVouchers, warnings, strictMode
            );
            BigDecimal shopShippingDiscount = voucherEvaluator.applyShopVoucher(
                    shopVouchers.shippingVouchers().get(shopId), shop, shopSubtotal, shopShippingFee,
                    appliedVouchers, warnings, strictMode
            );

            shopProductDiscountMap.put(shopId, shopProductDiscount);
            shopBaseProductAmountMap.put(shopId, shopSubtotal.subtract(shopProductDiscount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP));
            totalShopProductDiscount = totalShopProductDiscount.add(shopProductDiscount);

            shopShippingDiscountMap.put(shopId, shopShippingDiscount);
            shopBaseShippingFeeMap.put(shopId, shopShippingFee.subtract(shopShippingDiscount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP));
            totalShopShippingDiscount = totalShopShippingDiscount.add(shopShippingDiscount);

            shopAppliedVouchersMap.put(shopId, appliedVouchers);
        }

        return new ShopPassResult(
                totalProductAmount,
                totalShippingFee,
                totalShopProductDiscount,
                totalShopShippingDiscount,
                shopSubtotalMap,
                shopProductDiscountMap,
                shopBaseProductAmountMap,
                shopShippingDiscountMap,
                shopBaseShippingFeeMap,
                shopAppliedVouchersMap,
                rawItemPreviewsMap
        );
    }

    private List<CartItemPreviewResponse> buildRawItemPreviews(
            List<CartItem> shopItems,
            Map<UUID, String> fallbackCoverMap
    ) {
        List<CartItemPreviewResponse> rawItems = new ArrayList<>(shopItems.size());
        for (CartItem item : shopItems) {
            Product product = item.getProduct();
            ProductVariant variant = item.getProductVariant();

            BigDecimal livePrice = (variant.getPrice() != null)
                    ? variant.getPrice().setScale(2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            int quantity = item.getQuantity();
            BigDecimal originalSubtotal = livePrice.multiply(BigDecimal.valueOf(quantity)).setScale(2, RoundingMode.HALF_UP);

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
        return rawItems;
    }

    private List<ShopCartPreviewGroupResponse> buildShopPreviewGroups(
            Map<UUID, Shop> shopMap,
            Map<UUID, BigDecimal> shopShippingFeeMap,
            ShopPassResult shopPass,
            BigDecimal totalPlatformProductDiscount,
            BigDecimal totalBaseProductAmount,
            BigDecimal totalPlatformShippingDiscount,
            BigDecimal totalBaseShippingFee
    ) {
        Map<UUID, BigDecimal> allocatedPlatformProductDiscountMap = proRataAllocator.allocateProRataToShops(
                totalPlatformProductDiscount, totalBaseProductAmount, shopPass.shopBaseProductAmountMap());
        Map<UUID, BigDecimal> allocatedPlatformShippingDiscountMap = proRataAllocator.allocateProRataToShops(
                totalPlatformShippingDiscount, totalBaseShippingFee, shopPass.shopBaseShippingFeeMap());

        BigDecimal zero = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        List<ShopCartPreviewGroupResponse> shopPreviewGroups = new ArrayList<>();

        for (UUID sId : shopMap.keySet()) {
            Shop shop = shopMap.get(sId);
            BigDecimal shopSubtotal = shopPass.shopSubtotalMap().get(sId);
            BigDecimal shippingFee = shopShippingFeeMap.getOrDefault(sId, DEFAULT_PLATFORM_SHIPPING_FEE);
            BigDecimal shopProductDiscount = shopPass.shopProductDiscountMap().getOrDefault(sId, zero);
            BigDecimal shopShippingDiscount = shopPass.shopShippingDiscountMap().getOrDefault(sId, zero);
            BigDecimal allocatedPlatformProduct = allocatedPlatformProductDiscountMap.getOrDefault(sId, zero);
            BigDecimal allocatedPlatformShipping = allocatedPlatformShippingDiscountMap.getOrDefault(sId, zero);

            BigDecimal finalShippingFee = shippingFee.subtract(shopShippingDiscount).subtract(allocatedPlatformShipping)
                    .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);

            BigDecimal totalProductDiscountForShop = shopProductDiscount.add(allocatedPlatformProduct).min(shopSubtotal);
            BigDecimal shopDiscountAmount = shopProductDiscount.add(shopShippingDiscount)
                    .add(allocatedPlatformProduct).add(allocatedPlatformShipping).setScale(2, RoundingMode.HALF_UP);

            BigDecimal shopFinalAmount = shopSubtotal.subtract(shopProductDiscount).subtract(allocatedPlatformProduct)
                    .max(BigDecimal.ZERO).add(finalShippingFee).setScale(2, RoundingMode.HALF_UP);

            List<CartItemPreviewResponse> finalItems = proRataAllocator.allocateProRataToItems(
                    shopPass.rawItemPreviewsMap().get(sId), shopSubtotal, totalProductDiscountForShop);

            List<AppliedVoucherPreviewResponse> appliedVouchers = shopPass.shopAppliedVouchersMap().getOrDefault(sId, List.of());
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
        return shopPreviewGroups;
    }

    private PricingCalculationResult aggregateGrandTotals(
            List<CartItem> items,
            ShopPassResult shopPass,
            BigDecimal totalPlatformProductDiscount,
            BigDecimal totalPlatformShippingDiscount,
            List<ShopCartPreviewGroupResponse> shopPreviewGroups,
            List<String> warnings
    ) {
        BigDecimal totalShopDiscountAmount = shopPass.totalShopProductDiscount()
                .add(shopPass.totalShopShippingDiscount()).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalPlatformDiscountAmount = totalPlatformProductDiscount
                .add(totalPlatformShippingDiscount).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalSavedAmount = totalShopDiscountAmount
                .add(totalPlatformDiscountAmount).setScale(2, RoundingMode.HALF_UP);

        BigDecimal finalProductAmount = shopPass.totalProductAmount()
                .subtract(shopPass.totalShopProductDiscount())
                .subtract(totalPlatformProductDiscount)
                .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal finalShippingFee = shopPass.totalShippingFee()
                .subtract(shopPass.totalShopShippingDiscount())
                .subtract(totalPlatformShippingDiscount)
                .max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal finalTotalAmount = finalProductAmount.add(finalShippingFee).setScale(2, RoundingMode.HALF_UP);

        int totalSelectedItems = items.stream().mapToInt(CartItem::getQuantity).sum();

        return new PricingCalculationResult(
                shopPass.totalProductAmount().setScale(2, RoundingMode.HALF_UP),
                shopPass.totalShippingFee().setScale(2, RoundingMode.HALF_UP),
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

    private record GroupedCartItems(
            Map<UUID, List<CartItem>> itemsByShopId,
            Map<UUID, Shop> shopMap
    ) {}

    private record ShopPassResult(
            BigDecimal totalProductAmount,
            BigDecimal totalShippingFee,
            BigDecimal totalShopProductDiscount,
            BigDecimal totalShopShippingDiscount,
            Map<UUID, BigDecimal> shopSubtotalMap,
            Map<UUID, BigDecimal> shopProductDiscountMap,
            Map<UUID, BigDecimal> shopBaseProductAmountMap,
            Map<UUID, BigDecimal> shopShippingDiscountMap,
            Map<UUID, BigDecimal> shopBaseShippingFeeMap,
            Map<UUID, List<AppliedVoucherPreviewResponse>> shopAppliedVouchersMap,
            Map<UUID, List<CartItemPreviewResponse>> rawItemPreviewsMap
    ) {}
}
